import type { Booking, PaymentMode } from "@prisma/client";
import { db } from "@/lib/db";
import { createBookingCheckout, refundPaymentIntent } from "@/lib/stripe";
import { sendNewBookingEmails, sendUnpaidBookingEmail } from "@/lib/email";
import { runAfterResponse } from "@/lib/after-response";
import { mediaUrl } from "@/modules/media/limits";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { onBookingCancelled } from "@/modules/shop/orders.service";
import { canReceivePayouts, PAYMENT_GRACE_MS, resolvePaymentMode } from "./online-payment";

export class PaymentError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type PaymentPageState = "pending" | "paid" | "expired" | "cancelled";

export interface PaymentPage {
  state: PaymentPageState;
  /** Paiement simulé : aucune somme réelle. */
  isTest: boolean;
  /** Le paiement peut-il être lancé maintenant ? */
  canPay: boolean;
  isRefunded: boolean;
  reference: string;
  startTime: string;
  staffName: string | null;
  clientEmail: string | null;
  expiresAt: string | null;
  totalCents: number;
  onlineCents: number;
  remainingCents: number;
  cancellationDelayHours: number;
  services: { name: string; durationMinutes: number; priceCents: number }[];
  order: { token: string; totalCents: number } | null;
  venue: { slug: string; name: string; address: string; phone: string | null; timezone: string; image: string | null };
}

const include = {
  venue: true,
  items: { orderBy: { startTime: "asc" as const }, include: { service: true, staff: { select: { name: true } } } },
  productOrders: { where: { status: { notIn: ["CANCELLED" as const, "EXPIRED" as const] } }, select: { publicToken: true, totalCents: true } },
};

async function findByToken(token: string) {
  const booking = await db.booking.findFirst({ where: { paymentToken: token }, include });
  if (!booking) throw new PaymentError("Rendez-vous introuvable.", 404);
  return booking;
}

const isLate = (b: Pick<Booking, "paymentExpiresAt">, marginMs = 0) =>
  b.paymentExpiresAt !== null && b.paymentExpiresAt.getTime() + marginMs <= Date.now();

export async function getPaymentPage(token: string): Promise<PaymentPage> {
  const [b, setting] = await Promise.all([findByToken(token), getPlatformSettings()]);
  const mode = resolvePaymentMode(setting);
  const state: PaymentPageState =
    b.status === "CANCELLED" ? (b.paymentStatus === "FAILED" ? "expired" : "cancelled")
    : b.status !== "PENDING_PAYMENT" ? "paid"
    : isLate(b) ? "expired" : "pending";
  return {
    state,
    isTest: b.stripePaymentIntentId ? b.stripePaymentIntentId.startsWith("pi_mock_") : mode === "TEST",
    canPay: state === "pending" && (mode === "TEST" || (mode === "LIVE" && canReceivePayouts(b.venue))),
    isRefunded: b.paymentStatus === "REFUNDED",
    reference: b.reference,
    startTime: (b.items[0]?.startTime ?? b.createdAt).toISOString(),
    staffName: b.items[0]?.staff.name ?? null,
    clientEmail: b.clientEmail?.endsWith("@belora-client.fr") ? null : b.clientEmail,
    expiresAt: b.paymentExpiresAt?.toISOString() ?? null,
    totalCents: b.totalPriceCents,
    onlineCents: b.depositCents,
    remainingCents: b.remainingCents,
    cancellationDelayHours: b.venue.cancellationDelayHours,
    services: b.items.map((i) => ({ name: i.service.name, durationMinutes: i.service.durationMinutes, priceCents: i.priceCents })),
    order: b.productOrders[0] ? { token: b.productOrders[0].publicToken, totalCents: b.productOrders[0].totalCents } : null,
    venue: {
      slug: b.venue.slug, name: b.venue.name, address: `${b.venue.address}, ${b.venue.postalCode} ${b.venue.city}`,
      phone: b.venue.phone, timezone: b.venue.timezone, image: b.venue.images[0] ? mediaUrl(b.venue.images[0]) : null,
    },
  };
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Lance le paiement. En mode simulé, `outcome` choisit la réponse de la banque ; en réel, renvoie la page à ouvrir. */
export async function startPayment(token: string, outcome?: "accepted" | "refused"): Promise<{ url: string | null }> {
  const b = await findByToken(token);
  if (b.status === "CONFIRMED") return { url: null };
  if (b.status !== "PENDING_PAYMENT" || isLate(b)) {
    throw new PaymentError("Le délai de paiement est passé et le créneau a été libéré. Choisissez un nouvel horaire.", 409);
  }
  const mode: PaymentMode = resolvePaymentMode(await getPlatformSettings());
  if (mode === "TEST") {
    if (outcome === "refused") throw new PaymentError("Votre banque a refusé le paiement. Rien n'a été débité : réessayez ou utilisez une autre carte.", 402);
    if (outcome !== "accepted") throw new PaymentError("Choisissez un résultat de paiement.");
    await confirmBookingPayment(b.id, `pi_mock_${b.id}_${Date.now()}`);
    return { url: null };
  }
  if (mode !== "LIVE" || !canReceivePayouts(b.venue)) {
    throw new PaymentError("Le paiement en ligne est momentanément indisponible. Réessayez dans quelques minutes ou contactez le salon.", 503);
  }
  const url = await createBookingCheckout({
    bookingId: b.id, venueId: b.venueId, amountCents: b.depositCents, currency: b.venue.currency,
    customerEmail: b.clientEmail?.endsWith("@belora-client.fr") ? null : b.clientEmail,
    label: `${b.remainingCents > 0 ? "Acompte" : "Rendez-vous"} chez ${b.venue.name} (${b.reference})`,
    destinationAccountId: b.venue.stripeAccountId!,
    applicationFeeCents: b.commissionCollectedCents + b.paymentFeeCents,
    returnUrl: `${appUrl()}/pay/${token}`,
  });
  return { url };
}

/** Paiement reçu : confirme une seule fois. Un paiement en trop, ou arrivé après la libération du créneau, est rendu. */
export async function confirmBookingPayment(bookingId: string, paymentIntentId: string): Promise<boolean> {
  const { count } = await db.booking.updateMany({
    where: {
      id: bookingId, status: "PENDING_PAYMENT",
      OR: [{ paymentExpiresAt: null }, { paymentExpiresAt: { gt: new Date(Date.now() - PAYMENT_GRACE_MS) } }],
    },
    data: { status: "CONFIRMED", paymentStatus: "SUCCEEDED", stripePaymentIntentId: paymentIntentId, paymentExpiresAt: null },
  });
  if (count > 0) {
    if (process.env.NODE_ENV !== "test") runAfterResponse(() => sendNewBookingEmails(bookingId));
    return true;
  }
  const booking = await db.booking.findUnique({ where: { id: bookingId } });
  if (booking && booking.stripePaymentIntentId !== paymentIntentId) {
    await refundPaymentIntent(paymentIntentId, undefined, true);
    await releaseBooking(bookingId);
  }
  return false;
}

/** Libère un rendez-vous resté sans paiement, avec ses produits. */
export async function releaseBooking(bookingId: string): Promise<boolean> {
  const { count } = await db.booking.updateMany({
    where: { id: bookingId, status: "PENDING_PAYMENT" },
    data: { status: "CANCELLED", paymentStatus: "FAILED", cancellationReason: "Paiement en ligne non terminé", cancelledAt: new Date(), commissionCents: 0, commissionCollectedCents: 0, paymentFeeCents: 0 },
  });
  if (count === 0) return false;
  await onBookingCancelled(bookingId, { neverConfirmed: true });
  return true;
}

/** Le client renonce avant d'avoir payé. */
export async function abandonPayment(token: string): Promise<void> {
  const b = await findByToken(token);
  if (!(await releaseBooking(b.id))) throw new PaymentError("Ce rendez-vous n'est plus en attente de paiement. Actualisez la page.", 409);
}

/** Tâche horaire : annule les rendez-vous jamais payés et propose au client de réserver à nouveau. */
export async function releaseUnpaidBookings(now: Date = new Date()): Promise<number> {
  const late = await db.booking.findMany({
    where: { status: "PENDING_PAYMENT", paymentExpiresAt: { lte: new Date(now.getTime() - PAYMENT_GRACE_MS) } },
    select: { id: true },
  });
  let released = 0;
  for (const { id } of late) {
    if (!(await releaseBooking(id))) continue;
    released += 1;
    await sendUnpaidBookingEmail(id);
  }
  return released;
}

/** Rend au client ce qu'il a payé en ligne. Faux si rien n'était payé ou si le remboursement a échoué. */
export async function refundBookingPayment(bookingId: string): Promise<boolean> {
  const b = await db.booking.findUnique({ where: { id: bookingId } });
  if (!b || b.paymentStatus !== "SUCCEEDED" || b.depositCents === 0 || !b.stripePaymentIntentId) return false;
  try {
    await refundPaymentIntent(b.stripePaymentIntentId, b.depositCents, true);
  } catch (err) {
    console.error("Remboursement impossible pour le rendez-vous", b.reference, err);
    return false;
  }
  await db.booking.update({
    where: { id: b.id },
    data: { paymentStatus: "REFUNDED", remainingCents: b.totalPriceCents, commissionCollectedCents: 0, paymentFeeCents: 0 },
  });
  return true;
}
