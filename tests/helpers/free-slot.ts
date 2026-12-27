import { AvailabilityService } from "@/modules/availability/availability.service";

/** Premier créneau vraiment proposé, à partir de deux semaines : le salon peut être fermé un jour donné. */
export async function firstFreeSlot(params: { venueId: string; serviceIds: string[]; staffId?: string }) {
  for (let i = 14; i < 28; i++) {
    const date = new Date(Date.now() + i * 24 * 3_600_000).toISOString().slice(0, 10);
    const { slots } = await AvailabilityService.getAvailableSlots({ ...params, date });
    if (slots[0]) return slots[0];
  }
  throw new Error("Aucun créneau libre pour le test.");
}
