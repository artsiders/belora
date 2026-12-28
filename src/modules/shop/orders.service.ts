import type { CancelledBy } from "@prisma/client";
import { randomBytes, randomInt } from "node:crypto";
import type { Prisma, ProductOrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { runAfterResponse } from "@/lib/after-response";
import type { CreateOrderInput, OrderAction } from "@/lib/validations/shop.schema";
import { OPEN_ORDER_STATUSES } from "./collect";
import { ShopError } from "./errors";
import { sendOrderEmail, type OrderEmailKind } from "./order-emails";
import { discountedPrice, maxQuantity, onlineStock, pickupWindow, shopCommissionRate } from "./rules";
import { resolveVenueShopSettings } from "./settings";
import { getPlatformShopSettings, getShopContext, PUBLIC_PRODUCT_WHERE } from "./shop.service";
import { lockVenue, moveStock } from "./stock.service";

const OPEN: ProductOrderStatus[] = [...OPEN_ORDER_STATUSES];
const HOUR = 3_600_000;

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans 0/O ni 1/I
const newReference = () =>
  `CMD-${Array.from({ length: 6 }, () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]).join("")}`;

/** Un même numéro peut avoir été saisi avec ou sans espaces, ou en +33. */
function phoneVariants(phone: string): string[] {
  const digits = phone.replace(/[^\d+]/g, "").replace(/^(\+33|0033)/, "0");
  return [...new Set([phone, digits, digits.replace(/(\d{2})(?=\d)/g, "$1 "), digits.replace(/^0/, "+33")])];
}

const notify = (orderId: string, kind: OrderEmailKind) => runAfterResponse(() => sendOrderEmail(orderId, kind));

/* ---------------------------------------------------------------- Création */

export async function createOrder(input: CreateOrderInput, userId: string | null) {
  const ctx = await getShopContext({ id: input.venueId });
  if (!ctx?.isOpen) throw new ShopError("Cette boutique n'est pas ouverte pour le moment.", 409);
  const { settings, platform, venue } = ctx;
  if (settings.requireAccount && !userId) throw new ShopError("Connectez-vous pour commander dans cette boutique.", 401);

  const phones = phoneVariants(input.clientPhone);
  const email = input.clientEmail.toLowerCase().trim() || null;
  const identity = [{ clientPhone: { in: phones } }, ...(email ? [{ clientEmail: email }] : [])];

  // Retrait pendant un rendez-vous : il doit être à venir, dans ce salon, et appartenir au client
  const booking = input.bookingId
    ? await db.booking.findFirst({
        where: {
          id: input.bookingId,
          venueId: venue.id,
          status: { in: ["CONFIRMED", "PENDING_PAYMENT"] },
          OR: [...(userId ? [{ customer: { userId } }] : []), ...identity],
        },
        include: { items: { orderBy: { startTime: "asc" }, take: 1 } },
      })
    : null;
  if (input.bookingId && !booking) throw new ShopError("Ce rendez-vous n'est plus disponible pour un retrait.");
  if (booking && !settings.pickupWithBooking) throw new ShopError("Cette boutique ne propose pas le retrait pendant un rendez-vous.");
  if (!booking && !settings.pickupStandalone) throw new ShopError("Cette boutique propose uniquement le retrait pendant un rendez-vous.");
  const bookingStart = booking?.items[0]?.startTime ?? null;
  const now = new Date();
  if (bookingStart && bookingStart < now) throw new ShopError("Ce rendez-vous est déjà passé.");

  const units = input.items.reduce((acc, i) => acc + i.quantity, 0);
  if (units > settings.maxUnitsPerOrder) throw new ShopError(`${settings.maxUnitsPerOrder} articles maximum par commande.`);

  const order = await db.$transaction(async (tx) => {
    await lockVenue(tx, venue.id);

    const openOrders = await tx.productOrder.count({
      where: { venueId: venue.id, status: { in: OPEN }, OR: [...(userId ? [{ userId }] : []), ...identity] },
    });
    if (openOrders >= settings.maxOpenOrdersPerCustomer) {
      throw new ShopError("Vous avez déjà des commandes à retirer dans ce salon. Récupérez-les avant d'en passer une autre.");
    }

    const products = await tx.product.findMany({
      where: { id: { in: input.items.map((i) => i.productId) }, venueId: venue.id, ...PUBLIC_PRODUCT_WHERE },
    });
    const discount = booking ? settings.bookingDiscountPercent : 0;
    const lines = input.items.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) throw new ShopError("Un produit de votre panier n'est plus en vente. Retirez-le pour continuer.", 409);
      const max = maxQuantity(onlineStock(product.stock, settings.safetyStock), product.maxPerOrder, settings);
      if (item.quantity > max) {
        throw new ShopError(
          max === 0 ? `« ${product.name} » n'est plus disponible.` : `« ${product.name} » : ${max} maximum par commande.`,
          409
        );
      }
      return { product, quantity: item.quantity, unitPriceCents: discountedPrice(product.priceCents, discount) };
    });
    const subtotalCents = lines.reduce((acc, l) => acc + l.product.priceCents * l.quantity, 0);
    const totalCents = lines.reduce((acc, l) => acc + l.unitPriceCents * l.quantity, 0);
    if (subtotalCents < settings.minOrderCents) {
      throw new ShopError(`Commande minimum : ${(settings.minOrderCents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}.`);
    }

    let customer = booking?.customerId
      ? await tx.customerCRM.findUnique({ where: { id: booking.customerId } })
      : await tx.customerCRM.findFirst({
          where: { venueId: venue.id, OR: [{ phone: { in: phones } }, ...(email ? [{ email }] : []), ...(userId ? [{ userId }] : [])] },
        });
    // Le rendez-vous vient peut-être de créer la fiche client : c'est lui qui sait si le client est nouveau
    const isNewClient = booking ? booking.isNewClient : !customer;
    if (!customer) {
      const [firstName, ...rest] = input.clientName.split(/\s+/);
      customer = await tx.customerCRM.create({
        data: { venueId: venue.id, userId, firstName, lastName: rest.join(" "), email, phone: input.clientPhone, totalVisits: 0 },
      });
    }

    const channel = booking?.channel ?? (input.source === "direct" ? "DIRECT_LINK" : "MARKETPLACE");
    const created = await tx.productOrder.create({
      data: {
        reference: newReference(),
        publicToken: randomBytes(24).toString("base64url"),
        venueId: venue.id,
        bookingId: booking?.id,
        userId,
        customerId: customer.id,
        clientName: input.clientName,
        clientEmail: email,
        clientPhone: input.clientPhone,
        note: settings.allowNote ? input.note || null : null,
        status: settings.autoAccept ? "CONFIRMED" : "PENDING",
        subtotalCents,
        discountPercent: discount,
        totalCents,
        channel,
        isNewClient,
        commissionRate: shopCommissionRate(platform, { channel, isNewClient, negotiatedRate: venue.shopCommissionRate }),
        ...pickupWindow(now, bookingStart, settings),
        lines: {
          create: lines.map(({ product, quantity, unitPriceCents }) => ({
            productId: product.id,
            name: product.name,
            brand: product.brand,
            image: product.images[0] ?? null,
            unitPriceCents,
            vatRateBps: product.vatRateBps,
            quantity,
            stockTracked: product.stock !== null,
          })),
        },
      },
    });

    for (const { product, quantity } of lines) {
      if (product.stock === null) continue;
      const reserved = await moveStock(tx, {
        product, type: "RESERVATION", delta: -quantity, quantity, reservedDelta: quantity, keep: settings.safetyStock, orderId: created.id,
      });
      if (!reserved) throw new ShopError(`« ${product.name} » n'est plus disponible dans cette quantité.`, 409);
    }
    return created;
  });

  notify(order.id, order.status === "PENDING" ? "RECEIVED" : "CONFIRMED");
  notify(order.id, "VENUE_NEW");
  return { id: order.id, reference: order.reference, token: order.publicToken, status: order.status };
}

/* ------------------------------------------------------------- Transitions */

/** Annule ou expire : le stock mis de côté est remis en vente. Sans effet si la commande est déjà close. */
async function closeOrder(orderId: string, venueId: string, status: "CANCELLED" | "EXPIRED", reason: string | null, cancelledBy: CancelledBy | null = null): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await lockVenue(tx, venueId);
    const { count } = await tx.productOrder.updateMany({
      where: { id: orderId, venueId, status: { in: OPEN }, ...(status === "EXPIRED" ? { expiresAt: { lte: new Date() } } : {}) },
      data: { status, closeReason: reason, cancelledBy, closedAt: new Date() },
    });
    if (count === 0) return false;
    const lines = await tx.productOrderLine.findMany({ where: { orderId, stockTracked: true }, include: { product: true } });
    for (const line of lines) {
      if (!line.product) continue;
      await moveStock(tx, {
        product: line.product, type: "RELEASE", delta: line.quantity, quantity: line.quantity, reservedDelta: -line.quantity, orderId,
      });
    }
    return true;
  });
}

const STALE = "Cette commande a changé entre-temps. Actualisez la page.";

export async function applyVenueAction(venueId: string, orderId: string, input: OrderAction) {
  const order = await db.productOrder.findFirst({ where: { id: orderId, venueId }, include: { venue: true } });
  if (!order) throw new ShopError("Commande introuvable.", 404);

  if (input.action === "cancel") {
    if (!(await closeOrder(orderId, venueId, "CANCELLED", input.reason || null, "VENUE"))) throw new ShopError(STALE, 409);
    notify(orderId, "CANCELLED_BY_VENUE");
    return;
  }

  const now = new Date();
  if (input.action === "extend") {
    const { holdDays } = resolveVenueShopSettings(await getPlatformShopSettings(), order.venue.shopSettings);
    const from = Math.max(now.getTime(), order.expiresAt.getTime());
    const { count } = await db.productOrder.updateMany({
      where: { id: orderId, status: { in: OPEN } },
      data: { expiresAt: new Date(from + holdDays * 24 * HOUR), reminderSentAt: null },
    });
    if (count === 0) throw new ShopError(STALE, 409);
    return;
  }

  const [from, data] =
    input.action === "accept"
      ? ([["PENDING"], { status: "CONFIRMED" }] as const)
      : ([["PENDING", "CONFIRMED"], { status: "READY", readyAt: now }] as const);
  const { count } = await db.productOrder.updateMany({ where: { id: orderId, status: { in: [...from] } }, data });
  if (count === 0) throw new ShopError(STALE, 409);
  notify(orderId, input.action === "accept" ? "CONFIRMED" : "READY");
}

export async function cancelByCustomer(token: string, reason?: string) {
  const order = await db.productOrder.findUnique({ where: { publicToken: token }, include: { venue: true } });
  if (!order) throw new ShopError("Commande introuvable.", 404);
  const settings = resolveVenueShopSettings(await getPlatformShopSettings(), order.venue.shopSettings);
  if (!settings.customerCanCancel) throw new ShopError("Contactez le salon pour annuler cette commande.", 403);
  if (!(await closeOrder(order.id, order.venueId, "CANCELLED", reason || null, "CLIENT"))) throw new ShopError(STALE, 409);
  notify(order.id, "VENUE_CANCELLED");
}

/** À appeler après l'annulation d'un rendez-vous. Ne fait jamais échouer l'annulation elle-même. */
/** `neverConfirmed` : l'acompte n'a pas été payé, les produits partent avec le rendez-vous quel que soit le réglage. */
export async function onBookingCancelled(bookingId: string, { neverConfirmed = false } = {}): Promise<void> {
  try {
    const orders = await db.productOrder.findMany({ where: { bookingId, status: { in: OPEN } }, include: { venue: true } });
    if (orders.length === 0) return;
    const settings = resolveVenueShopSettings(await getPlatformShopSettings(), orders[0].venue.shopSettings);
    for (const order of orders) {
      if (neverConfirmed || settings.onBookingCancelled === "CANCEL") {
        if (await closeOrder(order.id, order.venueId, "CANCELLED", "Rendez-vous annulé")) notify(order.id, "CANCELLED_WITH_BOOKING");
      } else {
        await db.productOrder.updateMany({
          where: { id: order.id, status: { in: OPEN } },
          data: { bookingId: null, reminderSentAt: null, ...pickupWindow(new Date(), null, settings) },
        });
      }
    }
  } catch (err) {
    console.error("[boutique] commandes du rendez-vous annulé", bookingId, err);
  }
}

/** Rendez-vous déplacé : la date de retrait suit. */
export async function onBookingMoved(bookingId: string, start: Date): Promise<void> {
  try {
    const orders = await db.productOrder.findMany({ where: { bookingId, status: { in: OPEN } }, include: { venue: true } });
    if (orders.length === 0) return;
    const settings = resolveVenueShopSettings(await getPlatformShopSettings(), orders[0].venue.shopSettings);
    await db.productOrder.updateMany({
      where: { id: { in: orders.map((o) => o.id) }, status: { in: OPEN } },
      data: { reminderSentAt: null, ...pickupWindow(new Date(), start, settings) },
    });
  } catch (err) {
    console.error("[boutique] commandes du rendez-vous déplacé", bookingId, err);
  }
}

/** Tâche horaire : rappels avant échéance, puis libération des commandes non retirées. */
export async function processOrderDeadlines(now = new Date()) {
  const platform = await getPlatformShopSettings();
  const expired = await db.productOrder.findMany({
    where: { status: { in: OPEN }, expiresAt: { lte: now } },
    select: { id: true, venueId: true },
    take: 500,
  });
  let expiredCount = 0;
  for (const order of expired) {
    if (await closeOrder(order.id, order.venueId, "EXPIRED", null)) {
      expiredCount++;
      await sendOrderEmail(order.id, "EXPIRED");
    }
  }

  const candidates = await db.productOrder.findMany({
    where: {
      status: { in: ["CONFIRMED", "READY"] },
      reminderSentAt: null,
      clientEmail: { not: null },
      pickupFrom: { lte: now },
      expiresAt: { gt: now, lte: new Date(now.getTime() + 168 * HOUR) },
    },
    include: { venue: { select: { shopSettings: true } } },
    take: 500,
  });
  let reminded = 0;
  for (const order of candidates) {
    const s = resolveVenueShopSettings(platform, order.venue.shopSettings);
    if (!s.emailExpiryReminder || order.expiresAt.getTime() - now.getTime() > s.reminderHoursBefore * HOUR) continue;
    if ((await sendOrderEmail(order.id, "REMINDER")).success) {
      await db.productOrder.update({ where: { id: order.id }, data: { reminderSentAt: now } });
      reminded++;
    }
  }
  return { expired: expiredCount, reminded };
}

/* ----------------------------------------------------------------- Lecture */

const orderInclude = {
  lines: { orderBy: { name: "asc" } },
  venue: true,
  booking: { include: { items: { orderBy: { startTime: "asc" }, take: 1, include: { service: true } } } },
  saleTicket: { select: { ticketNumber: true } },
} satisfies Prisma.ProductOrderInclude;

type OrderRow = Prisma.ProductOrderGetPayload<{ include: typeof orderInclude }>;

export interface OrderView {
  id: string;
  reference: string;
  status: ProductOrderStatus;
  subtotalCents: number;
  discountPercent: number;
  totalCents: number;
  note: string | null;
  createdAt: string;
  pickupFrom: string;
  expiresAt: string;
  closedAt: string | null;
  collectedAt: string | null;
  closeReason: string | null;
  booking: { id: string; startTime: string; serviceName: string } | null;
  lines: { id: string; name: string; brand: string | null; image: string | null; unitPriceCents: number; vatRateBps: number; quantity: number; collectedQuantity: number }[];
}

export interface CustomerOrder extends OrderView {
  token: string;
  venue: { name: string; slug: string; address: string; city: string; phone: string | null; timezone: string };
  pickupInstructions: string;
  canCancel: boolean;
}

export interface ProOrder extends OrderView {
  clientName: string;
  clientPhone: string;
  clientEmail: string | null;
  customerId: string | null;
  commissionCents: number;
  ticketNumber: string | null;
}

function toView(o: OrderRow): OrderView {
  const item = o.booking?.items[0];
  return {
    id: o.id,
    reference: o.reference,
    status: o.status,
    subtotalCents: o.subtotalCents,
    discountPercent: o.discountPercent,
    totalCents: o.totalCents,
    note: o.note,
    createdAt: o.createdAt.toISOString(),
    pickupFrom: o.pickupFrom.toISOString(),
    expiresAt: o.expiresAt.toISOString(),
    closedAt: o.closedAt?.toISOString() ?? null,
    collectedAt: o.collectedAt?.toISOString() ?? null,
    closeReason: o.closeReason,
    booking: o.booking && item ? { id: o.booking.id, startTime: item.startTime.toISOString(), serviceName: item.service.name } : null,
    lines: o.lines.map((l) => ({
      id: l.id, name: l.name, brand: l.brand, image: l.image, unitPriceCents: l.unitPriceCents, vatRateBps: l.vatRateBps, quantity: l.quantity, collectedQuantity: l.collectedQuantity,
    })),
  };
}

async function toCustomerOrders(rows: OrderRow[]): Promise<CustomerOrder[]> {
  const platform = await getPlatformShopSettings();
  return rows.map((o) => {
    const settings = resolveVenueShopSettings(platform, o.venue.shopSettings);
    return {
      ...toView(o),
      token: o.publicToken,
      venue: {
        name: o.venue.name, slug: o.venue.slug, address: o.venue.address, city: `${o.venue.postalCode} ${o.venue.city}`,
        phone: o.venue.phone, timezone: o.venue.timezone,
      },
      pickupInstructions: settings.pickupInstructions,
      canCancel: settings.customerCanCancel && OPEN.includes(o.status),
    };
  });
}

export async function getOrderByToken(token: string): Promise<CustomerOrder | null> {
  const row = await db.productOrder.findUnique({ where: { publicToken: token }, include: orderInclude });
  return row ? (await toCustomerOrders([row]))[0] : null;
}

export async function listCustomerOrders(userId: string): Promise<CustomerOrder[]> {
  const rows = await db.productOrder.findMany({ where: { userId }, include: orderInclude, orderBy: { createdAt: "desc" }, take: 50 });
  return toCustomerOrders(rows);
}

/** Rendez-vous à venir du client dans ce salon, proposés pour le retrait. */
export async function listPickupBookings(venueId: string, userId: string) {
  const rows = await db.booking.findMany({
    where: {
      venueId,
      status: "CONFIRMED",
      customer: { userId },
      items: { some: { startTime: { gt: new Date() } } },
    },
    include: { items: { orderBy: { startTime: "asc" }, include: { service: true } } },
    take: 5,
  });
  return rows
    .filter((b) => b.items[0])
    .map((b) => ({ id: b.id, startTime: b.items[0].startTime.toISOString(), serviceName: b.items.map((i) => i.service.name).join(", ") }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export type OrderFilter = "todo" | "ready" | "collected" | "closed" | "open";

const FILTERS: Record<OrderFilter, ProductOrderStatus[]> = {
  todo: ["PENDING", "CONFIRMED"],
  ready: ["READY"],
  open: OPEN,
  collected: ["COLLECTED"],
  closed: ["CANCELLED", "EXPIRED"],
};

export async function listVenueOrders(venueId: string, filter: OrderFilter, search = "") {
  const isOpen = filter === "todo" || filter === "ready" || filter === "open";
  const q = search.trim();
  const [rows, grouped] = await Promise.all([
    db.productOrder.findMany({
      where: {
        venueId,
        status: { in: FILTERS[filter] },
        ...(q
          ? {
              OR: [
                { reference: { contains: q, mode: "insensitive" as const } },
                { clientName: { contains: q, mode: "insensitive" as const } },
                { clientPhone: { contains: q } },
              ],
            }
          : {}),
      },
      include: orderInclude,
      orderBy: isOpen ? { pickupFrom: "asc" } : { updatedAt: "desc" },
      take: 100,
    }),
    db.productOrder.groupBy({ by: ["status"], where: { venueId }, _count: true }),
  ]);
  const count = (f: OrderFilter) => grouped.filter((g) => FILTERS[f].includes(g.status)).reduce((acc, g) => acc + g._count, 0);
  const orders: ProOrder[] = rows.map((o) => ({
    ...toView(o),
    clientName: o.clientName,
    clientPhone: o.clientPhone,
    clientEmail: o.clientEmail,
    customerId: o.customerId,
    commissionCents: o.commissionCents,
    ticketNumber: o.saleTicket?.ticketNumber ?? null,
  }));
  return { orders, counts: { todo: count("todo"), ready: count("ready"), collected: count("collected"), closed: count("closed") } };
}

export type VenueOrders = Awaited<ReturnType<typeof listVenueOrders>>;
