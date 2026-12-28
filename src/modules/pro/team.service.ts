import { db } from "@/lib/db";
import { AGENDA_TX, lockAgenda } from "@/modules/availability/day-capacity";
import { assertWithinPlanLimit, lockPlanUsage } from "@/modules/billing/subscription.service";
import { occupyingBookingWhere } from "@/modules/booking/online-payment";

/** Départ et retour d'un collaborateur. Sa fiche est conservée : les anciens rendez-vous gardent son nom. */

export interface FormerStaff {
  id: string;
  name: string;
  role: string;
}

export function listFormerStaff(venueId: string): Promise<FormerStaff[]> {
  return db.staffMember.findMany({
    where: { venueId, isActive: false },
    select: { id: true, name: true, role: true },
    orderBy: { updatedAt: "desc" },
  });
}

/** Plus réservable, plus compté dans le forfait, et sans accès à l'espace du salon. */
export async function removeStaffMember(venueId: string, id: string) {
  await db.$transaction(async (tx) => {
    // Même verrou que les réservations : aucun client ne peut choisir cette personne pendant son retrait
    await lockAgenda(tx, venueId);
    const team = await tx.staffMember.findMany({ where: { venueId, isActive: true }, select: { id: true, name: true } });
    const member = team.find((m) => m.id === id);
    if (!member) throw new Error("Collaborateur introuvable.");
    if (team.length === 1) throw new Error("Il doit rester au moins une personne pour recevoir vos clients.");

    const upcoming = await tx.bookingItem.count({
      where: { staffId: id, endTime: { gt: new Date() }, booking: occupyingBookingWhere() },
    });
    if (upcoming > 0) {
      throw new Error(
        upcoming === 1
          ? `${member.name} a encore un rendez-vous à venir. Confiez-le à quelqu'un d'autre ou annulez-le d'abord.`
          : `${member.name} a encore ${upcoming} rendez-vous à venir. Confiez-les à quelqu'un d'autre ou annulez-les d'abord.`
      );
    }

    // Sans elle, la prestation ne serait plus réservée à personne et toute l'équipe la proposerait
    const services = await tx.service.findMany({
      where: { venueId, isActive: true, staff: { some: { id } } },
      select: { name: true, staff: { where: { isActive: true }, select: { id: true } } },
    });
    const alone = services.find((s) => s.staff.length === 1);
    if (alone) {
      throw new Error(`Seul(e) ${member.name} réalise « ${alone.name} ». Modifiez d'abord cette prestation.`);
    }

    await tx.staffClockIn.updateMany({ where: { staffId: id, clockOutTime: null }, data: { clockOutTime: new Date() } });
    await tx.staffMember.update({ where: { id }, data: { isActive: false, services: { set: [] } } });
  }, AGENDA_TX);
}

export async function restoreStaffMember(venueId: string, id: string) {
  await db.$transaction(async (tx) => {
    await lockPlanUsage(tx, venueId);
    const member = await tx.staffMember.findFirst({ where: { id, venueId, isActive: false } });
    if (!member) throw new Error("Collaborateur introuvable.");
    await assertWithinPlanLimit(venueId, "staff", 1, tx);
    await tx.staffMember.update({ where: { id }, data: { isActive: true } });
  });
}
