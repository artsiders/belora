import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { ClientImportInput } from "@/lib/validations/client-import.schema";
import { isHealthVenue } from "@/modules/health/health.service";
import { lockVenue } from "@/modules/shop/stock.service";
import type { ImportRecord } from "./columns";
import { planImport, type PlannedRow } from "./plan";

const SELECT = {
  id: true, firstName: true, lastName: true, phone: true, email: true, notes: true,
  totalVisits: true, totalSpentCents: true, lastVisitAt: true,
} satisfies Prisma.CustomerCRMSelect;

async function buildPlan(tx: Prisma.TransactionClient, venueId: string, records: ImportRecord[], isHealth: boolean) {
  // Cabinet de santé : identité et coordonnées seulement
  const allowed = isHealth
    ? records.map(({ line, firstName, lastName, fullName, reversedName, phone, otherPhone, email }) => ({ line, firstName, lastName, fullName, reversedName, phone, otherPhone, email }))
    : records;
  const existing = await tx.customerCRM.findMany({ where: { venueId }, select: SELECT, orderBy: { createdAt: "asc" } });
  return planImport(allowed, existing);
}

export async function checkClientImport(venueId: string, records: ImportRecord[]): Promise<{ rows: PlannedRow[] }> {
  return { rows: (await buildPlan(db, venueId, records, await isHealthVenue(venueId))).rows };
}

/** Le fichier est réexaminé ici : une fiche créée entre la vérification et la validation n'est pas doublée. */
export async function importClients(venueId: string, input: ClientImportInput) {
  const isHealth = await isHealthVenue(venueId);
  const accepted = new Set(input.acceptedLines);
  return db.$transaction(
    async (tx) => {
      await lockVenue(tx, venueId);
      const plan = await buildPlan(tx, venueId, input.records, isHealth);
      const creations = plan.creations.filter((c) => !c.conflict || accepted.has(c.line));
      const { count: created } = await tx.customerCRM.createMany({ data: creations.map((c) => ({ ...c.data, venueId })) });
      const completions = input.completeExisting ? plan.completions : [];
      for (const { id, data } of completions) await tx.customerCRM.update({ where: { id }, data });
      return { created, completed: completions.length };
    },
    { timeout: 60_000 },
  );
}
