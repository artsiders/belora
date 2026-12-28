import { occupyingBookingWhere } from "@/modules/booking/online-payment";
import { BookingStatus, type Prisma } from "@prisma/client";
import { assignResources, overlaps, planItems, resourceSpan, staffSpans, type BookedItem, type Span, type TimedService } from "./capacity";
import {
  createUtcDateFromLocal,
  dateRangesOverlap,
  formatUtcToLocalParts,
  getDayOfWeekFromDateString,
  minutesRangesOverlap,
  timeStringToMinutes,
} from "./time-utils";

type Client = Prisma.TransactionClient;

/** Réservations d'un même salon l'une après l'autre : deux demandes simultanées ne prennent pas la même place. */
export async function lockAgenda(tx: Client, venueId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`agenda:${venueId}`}))`;
}

/** Attente maximale quand plusieurs réservations arrivent ensemble. */
export const AGENDA_TX = { maxWait: 10_000, timeout: 20_000 };

export const capacityServiceSelect = {
  staff: { select: { id: true } },
  resources: { where: { isActive: true }, select: { id: true }, orderBy: { name: "asc" } },
} satisfies Prisma.ServiceInclude;

export interface CapacityService extends TimedService {
  staff: { id: string }[];
  resources: { id: string }[];
}

/** Prestations dans l'ordre choisi par le client : la pose et la cabine en dépendent. */
export function inRequestedOrder<S extends { id: string }>(services: S[], ids: string[]): S[] {
  return [...services].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

function groupSpans(rows: (BookedItem & { key: string | null })[], spans: (item: BookedItem) => Span[]) {
  const map = new Map<string, Span[]>();
  for (const row of rows) {
    if (row.key) map.set(row.key, [...(map.get(row.key) ?? []), ...spans(row)]);
  }
  return map;
}

interface DayParams {
  venueId: string;
  date: string; // "YYYY-MM-DD", heure du salon
  timezone: string;
  bufferMinutes: number;
  services: CapacityService[];
}

export type StartCheck =
  | { free: { staffId: string; resourceIds: (string | null)[] }[] }
  | { free: []; reason: "hours" | "taken" };

/** Charge une journée du salon et dit, pour une heure de début, qui peut vraiment prendre le client. */
export async function loadDayCapacity(client: Client, { venueId, date, timezone, bufferMinutes, services }: DayParams) {
  const dayOfWeek = getDayOfWeekFromDateString(date);
  const dayStart = createUtcDateFromLocal(date, 0, timezone);
  const dayEnd = createUtcDateFromLocal(date, 24 * 60, timezone);
  const bufferMs = bufferMinutes * 60_000;
  const restricted = services.filter((s) => s.staff.length > 0);
  const needsResource = services.some((s) => s.resources.length > 0);

  const [opening, team, items] = await Promise.all([
    client.venueOpeningHour.findUnique({ where: { venueId_dayOfWeek: { venueId, dayOfWeek } } }),
    client.staffMember.findMany({
      where: { venueId, isActive: true },
      include: { schedules: { where: { dayOfWeek, isActive: true } }, timeOffs: true },
      orderBy: { createdAt: "asc" },
    }),
    client.bookingItem.findMany({
      where: { booking: { venueId, ...occupyingBookingWhere() }, startTime: { lt: dayEnd }, endTime: { gt: dayStart } },
      select: { staffId: true, resourceId: true, startTime: true, endTime: true, pauseStart: true, pauseEnd: true },
    }),
  ]);

  const staffBusy = groupSpans(items.map((i) => ({ ...i, key: i.staffId })), (i) => staffSpans(i, bufferMs));
  const resourceBusy = needsResource
    ? groupSpans(items.map((i) => ({ ...i, key: i.resourceId })), (i) => [resourceSpan(i, bufferMs)])
    : new Map<string, Span[]>();

  const open = opening?.isOpen ? timeStringToMinutes(opening.openTime) : 0;
  const close = opening?.isOpen ? timeStringToMinutes(opening.closeTime) : 0;
  const breakOf = (from?: string | null, to?: string | null) =>
    from && to ? ([timeStringToMinutes(from), timeStringToMinutes(to)] as const) : null;
  const venueBreak = breakOf(opening?.breakStart, opening?.breakEnd);

  // Seules les personnes habilitées pour toutes les prestations choisies, présentes ce jour-là
  const workers = team
    .filter((m) => restricted.every((s) => s.staff.some((x) => x.id === m.id)))
    .flatMap((m) => {
      const shift = m.schedules[0];
      const openAt = createUtcDateFromLocal(date, open, timezone);
      const closeAt = createUtcDateFromLocal(date, close, timezone);
      if (!opening?.isOpen || !shift || m.timeOffs.some((off) => dateRangesOverlap(off.startDate, off.endDate, openAt, closeAt))) return [];
      return [{
        member: m,
        from: Math.max(open, timeStringToMinutes(shift.plannedStart)),
        to: Math.min(close, timeStringToMinutes(shift.plannedEnd)),
        pause: breakOf(shift.breakStart, shift.breakEnd),
        busy: staffBusy.get(m.id) ?? [],
      }];
    });

  const totalMinutes = services.reduce((acc, s) => acc + s.durationMinutes, 0);

  return {
    isOpen: Boolean(opening?.isOpen),
    workers,
    totalMinutes,
    /** `startMinutes` : heure locale du salon, en minutes depuis minuit. */
    check(startMinutes: number, start: Date, staffId?: string | null): StartCheck {
      const endMinutes = startMinutes + totalMinutes;
      const during = (b: readonly [number, number] | null) => b !== null && minutesRangesOverlap(startMinutes, endMinutes, b[0], b[1]);
      const present = workers.filter(
        (w) => (!staffId || w.member.id === staffId) && startMinutes >= w.from && endMinutes <= w.to && !during(w.pause) && !during(venueBreak),
      );
      if (present.length === 0) return { free: [], reason: "hours" };

      const planned = planItems(services, start);
      const spans = planned.flatMap((i) => staffSpans(i, bufferMs));
      const available = present.filter((w) => !overlaps(spans, w.busy));
      const resourceIds =
        available.length > 0
          ? assignResources(planned.map((i) => ({ ...i, allowed: i.service.resources.map((r) => r.id) })), resourceBusy, bufferMs)
          : null;
      if (!resourceIds) return { free: [], reason: "taken" };
      return { free: available.map((w) => ({ staffId: w.member.id, resourceIds })) };
    },
  };
}

/** Date et minutes locales d'un instant, dans le fuseau du salon. */
export function localStart(start: Date, timezone: string) {
  const { date, time } = formatUtcToLocalParts(start, timezone);
  return { date, minutes: timeStringToMinutes(time) };
}

/**
 * Rendez-vous saisi par le salon : il décide de ses horaires et de son battement,
 * mais une personne ou une cabine ne sert jamais deux clients à la fois.
 */
export async function findAgendaConflict(
  tx: Client,
  item: BookedItem & { venueId: string; staffId: string; resourceId: string | null; excludeItemId?: string },
): Promise<"staff" | "resource" | null> {
  const others = await tx.bookingItem.findMany({
    where: {
      id: { not: item.excludeItemId },
      booking: { venueId: item.venueId, ...occupyingBookingWhere() },
      startTime: { lt: item.endTime },
      endTime: { gt: item.startTime },
      OR: [{ staffId: item.staffId }, ...(item.resourceId ? [{ resourceId: item.resourceId }] : [])],
    },
  });
  if (others.some((o) => o.staffId === item.staffId && overlaps(staffSpans(o), staffSpans(item)))) return "staff";
  if (item.resourceId && others.some((o) => o.resourceId === item.resourceId)) return "resource";
  return null;
}
