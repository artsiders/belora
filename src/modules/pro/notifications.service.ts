import type { CancelledBy } from "@prisma/client";
import { db } from "@/lib/db";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 30;
const LIMIT = 20;

export type ProNotificationKind = "BOOKING_NEW" | "BOOKING_CANCELLED" | "ORDER_NEW" | "ORDER_CANCELLED" | "ORDER_EXPIRED";

export interface ProNotification {
  id: string;
  kind: ProNotificationKind;
  title: string;
  clientName: string;
  /** Prestation, ou contenu de la commande. */
  detail: string;
  /** Début du rendez-vous concerné. */
  startTime: string | null;
  at: string;
  href: string;
}

export interface ProNotifications {
  items: ProNotification[];
  /** Dernière notification vue par cet utilisateur dans ce salon. */
  seenAt: string | null;
  timezone: string;
}

const byLabel = (by: CancelledBy | null) => (by === "CLIENT" ? " par le client" : by === "PLATFORM" ? " par Prestalinea" : "");

/**
 * Ce qui arrive au salon sans qu'il l'ait fait lui-même, lu directement dans les rendez-vous et les commandes.
 * Ses propres saisies et annulations n'y figurent pas.
 */
export async function getProNotifications(venueId: string, userId?: string): Promise<ProNotifications> {
  const since = new Date(Date.now() - WINDOW_DAYS * DAY);
  const bookingInclude = { items: { orderBy: { startTime: "asc" }, include: { service: { select: { name: true } } } } } as const;
  const orderInclude = { lines: { select: { quantity: true, name: true } } } as const;
  const notByVenue = { OR: [{ cancelledBy: null }, { cancelledBy: { not: "VENUE" as const } }] };

  const [venue, seen, bookings, cancelledBookings, orders, closedOrders] = await Promise.all([
    db.venue.findUniqueOrThrow({ where: { id: venueId }, select: { timezone: true } }),
    userId ? db.notificationSeen.findUnique({ where: { userId_venueId: { userId, venueId } } }) : null,
    db.booking.findMany({
      where: { venueId, channel: { not: "IN_SALON" }, status: { not: "PENDING_PAYMENT" }, createdAt: { gte: since } },
      include: bookingInclude, orderBy: { createdAt: "desc" }, take: LIMIT,
    }),
    db.booking.findMany({
      where: { venueId, status: "CANCELLED", cancelledAt: { gte: since }, ...notByVenue },
      include: bookingInclude, orderBy: { cancelledAt: "desc" }, take: LIMIT,
    }),
    db.productOrder.findMany({
      where: { venueId, channel: { not: "IN_SALON" }, createdAt: { gte: since } },
      include: orderInclude, orderBy: { createdAt: "desc" }, take: LIMIT,
    }),
    db.productOrder.findMany({
      where: {
        venueId, status: { in: ["CANCELLED", "EXPIRED"] }, closedAt: { gte: since },
        // L'annulation du rendez-vous est déjà annoncée : pas de doublon pour ses produits
        AND: [notByVenue, { OR: [{ bookingId: null }, { booking: { status: { not: "CANCELLED" } } }] }],
      },
      include: orderInclude, orderBy: { closedAt: "desc" }, take: LIMIT,
    }),
  ]);

  const dayOf = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: venue.timezone }).format(date);
  const fromBooking = (b: (typeof bookings)[number], kind: ProNotificationKind, title: string, at: Date): ProNotification => {
    const start = b.items[0]?.startTime ?? null;
    return {
      id: `${kind}-${b.id}`, kind, title, clientName: b.clientName,
      detail: b.items.map((i) => i.service.name).join(", "),
      startTime: start?.toISOString() ?? null, at: at.toISOString(),
      href: start ? `/pro/agenda?date=${dayOf(start)}` : "/pro/agenda",
    };
  };
  const fromOrder = (o: (typeof orders)[number], kind: ProNotificationKind, title: string, at: Date): ProNotification => ({
    id: `${kind}-${o.id}`, kind, title, clientName: o.clientName,
    detail: o.lines.map((l) => (l.quantity > 1 ? `${l.quantity} × ${l.name}` : l.name)).join(", "),
    startTime: null, at: at.toISOString(),
    href: `/pro/orders?tab=${o.status === "READY" ? "ready" : o.status === "COLLECTED" ? "collected" : o.status === "PENDING" || o.status === "CONFIRMED" ? "todo" : "closed"}`,
  });

  const items = [
    ...bookings.map((b) => fromBooking(b, "BOOKING_NEW", "Nouvelle réservation", b.createdAt)),
    ...cancelledBookings.map((b) => fromBooking(b, "BOOKING_CANCELLED", `Rendez-vous annulé${byLabel(b.cancelledBy)}`, b.cancelledAt!)),
    ...orders.map((o) => fromOrder(o, "ORDER_NEW", o.status === "PENDING" ? "Commande à accepter" : "Nouvelle commande", o.createdAt)),
    ...closedOrders.map((o) =>
      o.status === "EXPIRED"
        ? fromOrder(o, "ORDER_EXPIRED", "Commande non retirée à temps", o.closedAt!)
        : fromOrder(o, "ORDER_CANCELLED", `Commande annulée${byLabel(o.cancelledBy)}`, o.closedAt!)
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, LIMIT);

  return { items, seenAt: seen?.seenAt.toISOString() ?? null, timezone: venue.timezone };
}

/** Marque comme vu jusqu'à `seenAt` : ce qui arrive entre-temps reste non lu. Ne recule jamais. */
export async function markNotificationsSeen(venueId: string, userId: string, seenAt: Date): Promise<void> {
  const at = new Date(Math.min(seenAt.getTime(), Date.now()));
  await db.notificationSeen.createMany({ data: { userId, venueId, seenAt: at }, skipDuplicates: true });
  await db.notificationSeen.updateMany({ where: { userId, venueId, seenAt: { lt: at } }, data: { seenAt: at } });
}
