import { resolvePaymentMode, venuePaymentPolicy } from "@/modules/booking/online-payment";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { bookingWindowError, computeOnlinePaymentCents, findClosure } from "@/modules/booking/booking-policy";
import { db } from "@/lib/db";
import { capacityServiceSelect, inRequestedOrder, loadDayCapacity } from "./day-capacity";
import { createUtcDateFromLocal, minutesToTimeString } from "./time-utils";

export interface AvailableStaffSummary {
  id: string;
  name: string;
  role: string;
  color: string;
  avatarUrl?: string | null;
}

export interface AvailableSlot {
  time: string; // "09:30" (heure locale salon)
  startTime: string; // ISO UTC (ex: "2026-11-15T08:30:00.000Z")
  endTime: string; // ISO UTC (ex: "2026-11-15T09:15:00.000Z")
  totalDurationMinutes: number;
  availableStaff: AvailableStaffSummary[];
}

export interface AvailabilityResult {
  venueId: string;
  date: string; // "YYYY-MM-DD"
  isOpen: boolean;
  totalDurationMinutes: number;
  totalPriceCents: number;
  totalDepositCents: number;
  slots: AvailableSlot[];
}

export interface GetAvailabilityParams {
  venueId: string;
  serviceIds: string[];
  date: string; // "YYYY-MM-DD"
  staffId?: string | null; // Optionnel ("any" ou ID collaborateur précis)
}

export class AvailabilityService {
  /**
   * Calcule en temps réel l'ensemble des créneaux libres pour un salon,
   * une sélection de prestations et un jour donné.
   */
  public static async getAvailableSlots(
    params: GetAvailabilityParams
  ): Promise<AvailabilityResult> {
    const { venueId, serviceIds, date, staffId } = params;

    // 1. Récupération de l'établissement
    const venue = await db.venue.findUnique({
      where: { id: venueId },
      select: {
        id: true,
        timezone: true,
        status: true,
        onlineBookingEnabled: true,
        minBookingNoticeMinutes: true,
        maxBookingAdvanceDays: true,
        slotStepMinutes: true,
        bufferMinutes: true,
        onlinePaymentMode: true,
        depositScope: true,
        depositPercentage: true,
        stripeAccountId: true,
        stripeChargesEnabled: true,
        activity: { select: { isHealth: true } },
        closures: { where: { endDate: { gte: new Date(`${date}T00:00:00.000Z`) } } },
      },
    });

    // Fermé : salon non publié, réservation en ligne désactivée ou fermeture exceptionnelle
    if (
      !venue ||
      venue.status !== "PUBLISHED" ||
      !venue.onlineBookingEnabled ||
      findClosure(date, venue.closures)
    ) {
      return {
        venueId,
        date,
        isOpen: false,
        totalDurationMinutes: 0,
        totalPriceCents: 0,
        totalDepositCents: 0,
        slots: [],
      };
    }

    const timezone = venue.timezone || "Europe/Paris";

    // 2. Prestations sélectionnées, dans l'ordre choisi par le client
    const found = await db.service.findMany({
      where: {
        id: { in: serviceIds },
        venueId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        durationMinutes: true,
        processingTimeMinutes: true,
        processingStartMinutes: true,
        priceCents: true,
        depositCents: true,
        depositRequired: true,
        ...capacityServiceSelect,
      },
    });
    const services = inRequestedOrder(found, serviceIds);

    if (services.length === 0) {
      return {
        venueId,
        date,
        isOpen: true,
        totalDurationMinutes: 0,
        totalPriceCents: 0,
        totalDepositCents: 0,
        slots: [],
      };
    }

    // Durée totale = somme des prestations
    const totalDurationMinutes = services.reduce(
      (acc, s) => acc + s.durationMinutes,
      0
    );
    const totalPriceCents = services.reduce((acc, s) => acc + s.priceCents, 0);
    const totalDepositCents = computeOnlinePaymentCents(services, venuePaymentPolicy(venue, resolvePaymentMode(await getPlatformSettings())));

    // 3. Horaires, équipe, rendez-vous et cabines de la journée
    const day = await loadDayCapacity(db, { venueId, date, timezone, bufferMinutes: venue.bufferMinutes, services });
    if (!day.isOpen) {
      return { venueId, date, isOpen: false, totalDurationMinutes: 0, totalPriceCents: 0, totalDepositCents: 0, slots: [] };
    }

    const now = new Date();
    const wanted = staffId && staffId !== "any" ? staffId : null;
    const activeLocks = await db.holdingLock.findMany({
      where: { expiresAt: { gt: now }, lockKey: { startsWith: `lock:${venueId}:` } },
      select: { lockKey: true },
    });
    const locked = new Set(activeLocks.map((l) => l.lockKey));
    const members = new Map(day.workers.map((w) => [w.member.id, w.member]));

    // 4. Heures de début proposées, comptées depuis l'arrivée de chaque collaborateur
    const stepMinutes = venue.slotStepMinutes || 15;
    const staffAt = new Map<number, string[]>();
    for (const w of day.workers) {
      if (wanted && w.member.id !== wanted) continue;
      for (let m = w.from; m <= w.to - totalDurationMinutes; m += stepMinutes) {
        staffAt.set(m, [...(staffAt.get(m) ?? []), w.member.id]);
      }
    }

    const slots: AvailableSlot[] = [];
    for (const minutes of [...staffAt.keys()].sort((a, b) => a - b)) {
      const start = createUtcDateFromLocal(date, minutes, timezone);
      const window = { minNoticeMinutes: venue.minBookingNoticeMinutes, maxAdvanceDays: venue.maxBookingAdvanceDays };
      if (bookingWindowError(start, window, now)) continue;

      const startTime = start.toISOString();
      const availableStaff = day
        .check(minutes, start, wanted)
        .free.filter((f) => staffAt.get(minutes)!.includes(f.staffId) && !locked.has(`lock:${venueId}:${f.staffId}:${startTime}`))
        .map((f) => {
          const { id, name, role, color, avatarUrl } = members.get(f.staffId)!;
          return { id, name, role, color, avatarUrl };
        });
      if (availableStaff.length === 0) continue;

      slots.push({
        time: minutesToTimeString(minutes),
        startTime,
        endTime: createUtcDateFromLocal(date, minutes + totalDurationMinutes, timezone).toISOString(),
        totalDurationMinutes,
        availableStaff,
      });
    }

    return {
      venueId,
      date,
      isOpen: true,
      totalDurationMinutes,
      totalPriceCents,
      totalDepositCents,
      slots,
    };
  }
}
