/**
 * Ajoute les métiers de santé et les trois cabinets fictifs, sans rien effacer.
 * Relançable : un cabinet déjà présent est laissé tel quel.
 * Usage : pnpm tsx scripts/seed-health.ts
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { seedHealthVenues } from "../prisma/seed/demo";

async function main() {
  // Même mot de passe que les autres comptes de démonstration
  const pro = await db.user.findUnique({ where: { email: "pro@yopmail.com" }, select: { passwordHash: true } });
  if (!pro?.passwordHash) throw new Error("Compte de démonstration pro introuvable : lancez d'abord le seed principal.");
  console.log(await seedHealthVenues(db, pro.passwordHash));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => process.exit(process.exitCode ?? 0));
