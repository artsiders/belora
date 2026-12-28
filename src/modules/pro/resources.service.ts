import { BookingStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { ResourceInput } from "@/lib/validations/service.schema";
import { assertWithinPlanLimit, lockPlanUsage } from "@/modules/billing/subscription.service";

/** Cabines, fauteuils et postes d'un salon. */

const COLORS = ["#71717a", "#a1a1aa", "#82385a", "#a04f6d", "#52525b"];

async function findOwn(venueId: string, id: string) {
  const resource = await db.resource.findFirst({ where: { id, venueId, isActive: true } });
  if (!resource) throw new Error("Cabine ou poste introuvable.");
  return resource;
}

export async function createResource(venueId: string, input: ResourceInput) {
  return db.$transaction(async (tx) => {
    await lockPlanUsage(tx, venueId);
    await assertWithinPlanLimit(venueId, "resources", 1, tx);
    const count = await tx.resource.count({ where: { venueId } });
    return tx.resource.create({ data: { ...input, venueId, color: COLORS[count % COLORS.length] } });
  });
}

export async function updateResource(venueId: string, id: string, input: ResourceInput) {
  await findOwn(venueId, id);
  return db.resource.update({ where: { id }, data: input });
}

/** Retirée de l'agenda ; les anciens rendez-vous gardent son nom. */
export async function removeResource(venueId: string, id: string) {
  await findOwn(venueId, id);
  const [services, upcoming] = await Promise.all([
    db.service.findMany({
      where: { venueId, isActive: true, resources: { some: { id } } },
      select: { name: true, resources: { where: { isActive: true }, select: { id: true } } },
    }),
    db.bookingItem.count({
      where: { resourceId: id, endTime: { gt: new Date() }, booking: { status: { not: BookingStatus.CANCELLED } } },
    }),
  ]);
  // Sans elle, la prestation n'exigerait plus rien et accepterait trop de clients
  const dependent = services.find((s) => s.resources.length === 1);
  if (dependent) throw new Error(`« ${dependent.name} » ne peut se faire que là. Modifiez d'abord cette prestation.`);
  if (upcoming > 0) throw new Error("Des rendez-vous à venir y sont prévus. Déplacez-les ou annulez-les d'abord.");
  return db.resource.update({ where: { id }, data: { isActive: false, services: { set: [] } } });
}
