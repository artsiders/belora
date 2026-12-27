import type { Service } from "@prisma/client";
import type { ProService } from "@/lib/data/pro-mock-data";

/** Prestation telle que l'espace pro l'affiche et la modifie. */
export function toProService(s: Service & { staff: { id: string }[]; resources: { id: string }[] }): ProService {
  return {
    id: s.id,
    name: s.name,
    categoryId: s.categoryId,
    durationMinutes: s.durationMinutes,
    breakDurationMinutes: s.processingTimeMinutes,
    breakStartMinutes: s.processingStartMinutes,
    priceEuros: s.priceCents / 100,
    depositRequired: s.depositRequired,
    depositAmountEuros: s.depositCents / 100,
    assignedStaffIds: s.staff.map((x) => x.id),
    requiredResourceIds: s.resources.map((x) => x.id),
    description: s.description || "",
  };
}
