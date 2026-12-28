import type { CancelledBy } from "@prisma/client";
import { db } from "@/lib/db";
import { hasAccess, ownAgendaOnly, type VenueAccess } from "@/modules/pro/access";
import { reachedTrialNotices, type TrialNoticeKind } from "@/modules/billing/trial-notice";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 30;
const LIMIT = 20;

export type ProNotificationKind = "BOOKING_NEW" | "BOOKING_CANCELLED" | "ORDER_NEW" | "ORDER_CANCELLED" | "ORDER_EXPIRED" | "TRIAL";

export interface ProNotification {
  id: string;
  kind: ProNotificationKind;
  title: string;
  /** Vide pour une alerte de fin d'essai. */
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

const TRIAL_TITLES: Record<TrialNoticeKind, string> = {
  SOON: "Votre essai se termine bientôt",
  LAST_DAY: "Dernier jour d'essai",
  ENDED: "Essai terminé, réservations en ligne fermées",
};

const byLabel = (by: CancelledBy | null) => (by === "CLIENT" ? " par le client" : by === "PLATFORM" ? " par Prestalinea" : "");

/**
 * Ce qui arrive au salon sans qu'il l'ait fait lui-même, lu directement dans les rendez-vous et les commandes.
 * Ses propres saisies et annulations n'y figurent pas.
 */
export async function getProNotifications(venueId: string, userId?: string, access?: VenueAccess): Promise<ProNotifications> {
  const since = new Date(Date.now() - WINDOW_DAYS * DAY);
  const bookingInclude = { items: { orderBy: { startTime: "asc" }, include: { service: { select: { name: true } } } } } as const;
  const orderInclude = { lines: { select: { quantity: true, name: true } } } as const;
  // Chacun n'est prévenu que de ce qu'il peut ouvrir
  const ownStaffId = access && ownAgendaOnly(access);
  const mine = ownStaffId === undefined ? {} : { items: { some: { staffId: ownStaffId } } };
  const seesOrders = !access || hasAccess(access, "SHOP");
  const notByVenue = { OR: [{ cancelledBy: null }, { cancelledBy: { not: "VENUE" as const } }] };

  const [venue, seen, setting, subscription, bookings, cancelledBookings, orders, closedOrders] = await Promise.all([
    db.venue.findUniqueOrThrow({ where: { id: venueId }, select: { timezone: true } }),
    userId ? db.notificationSeen.findUnique({ where: { userId_venueId: { userId, venueId } } }) : null,
    getPlatformSettings(),
    db.venueSubscription.findUnique({ where: { venueId } }),
    db.booking.findMany({
      // Jamais payé en ligne : le salon n'a pas à le voir passer
      where: { venueId, channel: { not: "IN_SALON" }, status: { not: "PENDING_PAYMENT" }, paymentStatus: { not: "FAILED" }, createdAt: { gte: since }, ...mine },
      include: bookingInclude, orderBy: { createdAt: "desc" }, take: LIMIT,
    }),
    db.booking.findMany({
      where: { venueId, status: "CANCELLED", paymentStatus: { not: "FAILED" }, cancelledAt: { gte: since }, ...notByVenue, ...mine },
      include: bookingInclude, orderBy: { cancelledAt: "desc" }, take: LIMIT,
    }),
    !seesOrders ? [] : db.productOrder.findMany({
      where: { venueId, channel: { not: "IN_SALON" }, createdAt: { gte: since } },
      include: orderInclude, orderBy: { createdAt: "desc" }, take: LIMIT,
    }),
    !seesOrders ? [] : db.productOrder.findMany({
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

  // Seule la dernière alerte atteinte s'affiche : « se termine bientôt » n'a plus de sens une fois l'essai fini
  const trial = subscription && (!access || access.isManager) ? reachedTrialNotices(subscription, setting.trialReminderDays).at(-1) : undefined;

  const items: ProNotification[] = [
    ...(trial
      ? [{
          id: `TRIAL-${trial.kind}-${trial.at.getTime()}`, kind: "TRIAL" as const, title: TRIAL_TITLES[trial.kind], clientName: "",
          detail: "Voir les forfaits", startTime: null, at: trial.at.toISOString(), href: "/pro/settings/subscription",
        }]
      : []),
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
