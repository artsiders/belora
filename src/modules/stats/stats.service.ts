import type { SaleLineType } from "@prisma/client";
import { db } from "@/lib/db";
import { staffSpans, type Span } from "@/modules/availability/capacity";
import { findClosure } from "@/modules/booking/booking-policy";
import { createUtcDateFromLocal, dateRangesOverlap, formatUtcToLocalParts, getDayOfWeekFromDateString, timeStringToMinutes } from "@/modules/availability/time-utils";
import { fillRate, mergeSpans, withoutBreak } from "./fill";
import { daysInMonth, monthDays, shiftMonth } from "./period";

const TOP_COUNT = 5;

export interface BestSeller {
  name: string;
  quantity: number;
  /** Après remise, acompte compris. */
  totalCents: number;
}

export interface TeamStats {
  id: string;
  name: string;
  isActive: boolean;
  appointments: number;
  noShows: number;
  /** 0 à 1 ; null si aucun horaire n'est prévu sur la période. */
  fillRate: number | null;
}

export interface VenueStats {
  month: string;
  isCurrentMonth: boolean;
  /** Premier mois consultable. */
  firstMonth: string;
  revenue: {
    /** Somme des tickets, comme dans les clôtures de caisse. */
    totalCents: number;
    ticketCount: number;
    /** Acomptes payés en ligne, déduits de ces tickets. */
    depositsCents: number;
    /** Même nombre de jours le mois précédent ; null s'il n'y a eu aucune vente. */
    previousCents: number | null;
    /** Dernier jour comparé du mois précédent. */
    previousLastDay: number;
    days: { date: string; cents: number }[];
  };
  bestServices: BestSeller[];
  bestProducts: BestSeller[];
  clients: { newCount: number; returningCount: number };
  team: TeamStats[];
}

/** Chiffres d'un mois. Le mois en cours s'arrête à aujourd'hui, et se compare aux mêmes jours du mois précédent. */
export async function getVenueStats(venueId: string, requestedMonth?: string | null, now = new Date()): Promise<VenueStats> {
  const venue = await db.venue.findUniqueOrThrow({
    where: { id: venueId },
    select: { timezone: true, createdAt: true, openingHours: true, closures: true },
  });
  const tz = venue.timezone;
  const today = formatUtcToLocalParts(now, tz).date;
  const currentMonth = today.slice(0, 7);
  const month = requestedMonth && requestedMonth < currentMonth ? requestedMonth : currentMonth;
  const isCurrentMonth = month === currentMonth;

  const lastDay = isCurrentMonth ? Number(today.slice(8)) : daysInMonth(month);
  const days = monthDays(month, lastDay);
  const previousMonth = shiftMonth(month, -1);
  const previousLastDay = isCurrentMonth ? Math.min(lastDay, daysInMonth(previousMonth)) : daysInMonth(previousMonth);

  const dayStart = (date: string) => createUtcDateFromLocal(date, 0, tz);
  const dayEnd = (date: string) => createUtcDateFromLocal(date, 24 * 60, tz);
  const from = dayStart(days[0]);
  const to = dayEnd(days[days.length - 1]);
  const previousDays = monthDays(previousMonth, previousLastDay);

  const [tickets, previous, items, team, firstTicket, firstItem] = await Promise.all([
    db.saleTicket.findMany({
      where: { venueId, createdAt: { gte: from, lt: to } },
      select: {
        createdAt: true, totalTtcCents: true, depositDeductedCents: true,
        lines: { select: { type: true, label: true, serviceId: true, productId: true, quantity: true, totalTtcCents: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.saleTicket.aggregate({
      where: { venueId, createdAt: { gte: dayStart(previousDays[0]), lt: dayEnd(previousDays[previousDays.length - 1]) } },
      _sum: { totalTtcCents: true },
      _count: true,
    }),
    db.bookingItem.findMany({
      where: { startTime: { gte: from, lt: to }, booking: { venueId, status: { in: ["CONFIRMED", "COMPLETED", "NO_SHOW"] } } },
      select: {
        staffId: true, startTime: true, endTime: true, pauseStart: true, pauseEnd: true,
        booking: { select: { id: true, status: true, customerId: true, clientPhone: true } },
      },
    }),
    db.staffMember.findMany({
      where: { venueId },
      include: { schedules: { where: { isActive: true } }, timeOffs: true },
      orderBy: { createdAt: "asc" },
    }),
    db.saleTicket.findFirst({ where: { venueId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    db.bookingItem.findFirst({ where: { booking: { venueId } }, orderBy: { startTime: "asc" }, select: { startTime: true } }),
  ]);

  const byDay = new Map(days.map((d) => [d, 0]));
  for (const t of tickets) {
    const { date } = formatUtcToLocalParts(t.createdAt, tz);
    byDay.set(date, (byDay.get(date) ?? 0) + t.totalTtcCents);
  }

  const lines = tickets.flatMap((t) => t.lines);
  const started = items.filter((i) => i.startTime <= now);

  const firstDates = [venue.createdAt, firstTicket?.createdAt, firstItem?.startTime].filter((d): d is Date => Boolean(d));
  const firstMonth = formatUtcToLocalParts(new Date(Math.min(...firstDates.map(Number))), tz).date.slice(0, 7);

  return {
    month,
    isCurrentMonth,
    firstMonth: firstMonth < currentMonth ? firstMonth : currentMonth,
    revenue: {
      totalCents: tickets.reduce((sum, t) => sum + t.totalTtcCents, 0),
      ticketCount: tickets.length,
      depositsCents: tickets.reduce((sum, t) => sum + t.depositDeductedCents, 0),
      previousCents: previous._count > 0 ? (previous._sum.totalTtcCents ?? 0) : null,
      previousLastDay,
      days: [...byDay].map(([date, cents]) => ({ date, cents })),
    },
    bestServices: bestSellers(lines, "SERVICE"),
    bestProducts: bestSellers(lines, "PRODUCT"),
    clients: await countClients(venueId, from, started.filter((i) => i.booking.status !== "NO_SHOW").map((i) => i.booking)),
    team: team.flatMap((member) => {
      const own = items.filter((i) => i.staffId === member.id);
      if (!member.isActive && own.length === 0) return [];
      const past = started.filter((i) => i.staffId === member.id);
      const count = (list: typeof past) => new Set(list.map((i) => i.booking.id)).size;
      // Avant l'arrivée de la personne, ses horaires ne comptent pas comme du temps libre
      const firstAppointment = Math.min(...own.map((i) => i.startTime.getTime()), member.createdAt.getTime());
      const arrival = formatUtcToLocalParts(new Date(firstAppointment), tz).date;
      const working = member.isActive ? days.filter((d) => d >= arrival && !findClosure(d, venue.closures)).flatMap((d) => workingSpans(d, tz, venue.openingHours, member)) : [];
      return [{
        id: member.id,
        name: member.name,
        isActive: member.isActive,
        appointments: count(past),
        noShows: count(past.filter((i) => i.booking.status === "NO_SHOW")),
        fillRate: fillRate(working, mergeSpans(own.filter((i) => i.booking.status !== "NO_SHOW").flatMap((i) => staffSpans(i)))),
      }];
    }),
  };
}

function bestSellers(
  lines: { type: SaleLineType; label: string; serviceId: string | null; productId: string | null; quantity: number; totalTtcCents: number }[],
  type: SaleLineType,
): BestSeller[] {
  const byItem = new Map<string, BestSeller>();
  for (const l of lines) {
    if (l.type !== type) continue;
    const key = l.serviceId ?? l.productId ?? l.label;
    const row = byItem.get(key) ?? { name: l.label, quantity: 0, totalCents: 0 };
    // Le nom le plus récent l'emporte si la prestation a été renommée
    byItem.set(key, { name: l.label, quantity: row.quantity + l.quantity, totalCents: row.totalCents + l.totalTtcCents });
  }
  return [...byItem.values()].sort((a, b) => b.totalCents - a.totalCents || b.quantity - a.quantity).slice(0, TOP_COUNT);
}

/** Nouveau : aucune visite avant la période, ni dans l'agenda ni dans la fiche client. */
async function countClients(venueId: string, from: Date, bookings: { customerId: string | null; clientPhone: string }[]) {
  const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-9);
  const visitors = new Map(bookings.map((b) => [b.customerId ?? phoneKey(b.clientPhone), b]));
  const ids = [...visitors.values()].flatMap((b) => b.customerId ?? []);
  if (visitors.size === 0) return { newCount: 0, returningCount: 0 };

  const [earlier, records] = await Promise.all([
    db.booking.findMany({
      where: { venueId, status: { in: ["CONFIRMED", "COMPLETED"] }, items: { some: { startTime: { lt: from } } } },
      select: { customerId: true, clientPhone: true },
    }),
    db.customerCRM.findMany({
      where: { venueId, id: { in: ids } },
      select: { id: true, totalVisits: true, _count: { select: { bookings: { where: { status: "COMPLETED", items: { some: { startTime: { gte: from } } } } } } } },
    }),
  ]);
  const knownIds = new Set(earlier.flatMap((b) => b.customerId ?? []));
  // Visites notées sur la fiche mais antérieures à l'agenda en ligne
  for (const r of records) if (r.totalVisits > r._count.bookings) knownIds.add(r.id);
  const phones = (list: typeof earlier) => new Set(list.map((b) => phoneKey(b.clientPhone)));
  const allPhones = phones(earlier);
  // Deux fiches peuvent partager un téléphone (une famille) : il ne sert que si l'une des visites n'a pas de fiche
  const loosePhones = phones(earlier.filter((b) => !b.customerId));

  const returningCount = [...visitors.values()].filter((b) =>
    b.customerId ? knownIds.has(b.customerId) || loosePhones.has(phoneKey(b.clientPhone)) : allPhones.has(phoneKey(b.clientPhone)),
  ).length;
  return { newCount: visitors.size - returningCount, returningCount };
}

interface DayHours { dayOfWeek: number; isOpen: boolean; openTime: string; closeTime: string; breakStart: string | null; breakEnd: string | null }
interface Worker {
  schedules: { dayOfWeek: number; plannedStart: string; plannedEnd: string; breakStart: string | null; breakEnd: string | null }[];
  timeOffs: { startDate: Date; endDate: Date }[];
}

/** Temps où la personne pouvait recevoir ce jour-là : mêmes règles que les créneaux proposés en ligne. */
function workingSpans(date: string, tz: string, hours: DayHours[], worker: Worker): Span[] {
  const dayOfWeek = getDayOfWeekFromDateString(date);
  const opening = hours.find((h) => h.dayOfWeek === dayOfWeek);
  const shift = worker.schedules.find((s) => s.dayOfWeek === dayOfWeek);
  if (!opening?.isOpen || !shift) return [];
  const at = (time: string) => createUtcDateFromLocal(date, timeStringToMinutes(time), tz);
  const openAt = at(opening.openTime);
  const closeAt = at(opening.closeTime);
  if (worker.timeOffs.some((off) => dateRangesOverlap(off.startDate, off.endDate, openAt, closeAt))) return [];
  const day = { start: Math.max(+openAt, +at(shift.plannedStart)), end: Math.min(+closeAt, +at(shift.plannedEnd)) };
  if (day.end <= day.start) return [];
  const pause = (from: string | null, to: string | null) => (from && to ? { start: +at(from), end: +at(to) } : null);
  return withoutBreak(day, pause(opening.breakStart, opening.breakEnd)).flatMap((s) => withoutBreak(s, pause(shift.breakStart, shift.breakEnd)));
}
