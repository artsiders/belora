import type { PrismaClient } from "@prisma/client";
import { resolvePaymentMode } from "../booking/online-payment";

/**
 * Amorçage idempotent de la facturation :
 * - crée les forfaits de départ s'ils n'existent pas (les modifications de l'admin ne sont jamais écrasées) ;
 * - définit le forfait par défaut s'il n'y en a pas ;
 * - attribue un forfait offert aux établissements existants sans abonnement ;
 * - remet au taux standard les salons qui portaient l'ancien taux codé en dur (1,8 %) ;
 * - confirme les rendez-vous bloqués sur un acompte impossible à payer.
 *
 * Les contenus ne décrivent que des fonctionnalités réellement disponibles.
 */
const STARTER_PLANS = [
  {
    slug: "atelier-solo",
    name: "Atelier Solo",
    description: null, // le titre de la carte vient de la taille d'équipe
    monthlyPriceCents: 3900,
    annualPriceCents: 3100,
    maxStaff: 1,
    maxResources: 2,
    maxVenues: 1,
    features: [],
    isHighlighted: false,
    highlightLabel: null,
    isContactSales: false,
    order: 0,
  },
  {
    slug: "maison-equipe",
    name: "Maison & Équipe",
    description: null, // le titre de la carte vient de la taille d'équipe
    monthlyPriceCents: 6900,
    annualPriceCents: 5500,
    maxStaff: 6,
    maxResources: 10,
    maxVenues: 1,
    features: [],
    isHighlighted: true,
    highlightLabel: "Recommandé",
    isContactSales: false,
    order: 1,
  },
  {
    slug: "grand-sanctuaire",
    name: "Grand Sanctuaire",
    description: null, // le titre de la carte vient de la taille d'équipe
    monthlyPriceCents: 11900,
    annualPriceCents: 9500,
    maxStaff: null,
    maxResources: null,
    maxVenues: null,
    features: [],
    isHighlighted: false,
    highlightLabel: null,
    isContactSales: true,
    order: 2,
  },
];

const LEGACY_HARDCODED_RATE = 0.018;

export async function bootstrapBilling(db: PrismaClient) {
  const report = { plansCreated: 0, venuesSubscribed: 0, venuesRateReset: 0, defaultPlanSet: false, unpaidDepositsCleared: 0 };

  for (const plan of STARTER_PLANS) {
    const existing = await db.subscriptionPlan.findUnique({ where: { slug: plan.slug } });
    if (!existing) {
      await db.subscriptionPlan.create({ data: plan });
      report.plansCreated++;
    }
  }

  let setting = await db.platformSetting.findFirst();
  if (!setting) setting = await db.platformSetting.create({ data: {} });

  if (!setting.defaultPlanId) {
    const fallback = await db.subscriptionPlan.findFirst({
      where: { isActive: true, isContactSales: false },
      orderBy: { order: "asc" },
    });
    if (fallback) {
      await db.platformSetting.update({ where: { id: setting.id }, data: { defaultPlanId: fallback.id } });
      report.defaultPlanSet = true;
    }
  }

  const grantPlan = await db.subscriptionPlan.findUnique({ where: { slug: "maison-equipe" } });
  if (grantPlan) {
    const venues = await db.venue.findMany({ where: { subscription: { is: null } }, select: { id: true } });
    for (const venue of venues) {
      await db.venueSubscription.create({
        data: { venueId: venue.id, planId: grantPlan.id, status: "ACTIVE", isComplimentary: true },
      });
      report.venuesSubscribed++;
    }
  }

  const reset = await db.venue.updateMany({
    // Comparaison tolérante : les flottants stockés ne sont pas toujours strictement égaux
    where: {
      commissionRate: { gte: LEGACY_HARDCODED_RATE - 1e-6, lte: LEGACY_HARDCODED_RATE + 1e-6 },
      commissionRateUntil: null,
    },
    data: { commissionRate: null },
  });
  report.venuesRateReset = reset.count;
  report.unpaidDepositsCleared = await clearUnpaidDeposits(db);

  return report;
}

/**
 * Paiement en ligne fermé : un acompte jamais payé redevient « tout au salon », et le rendez-vous est confirmé.
 * Un vrai paiement en cours (identifiant du prestataire) n'est jamais touché.
 */
export async function clearUnpaidDeposits(db: PrismaClient): Promise<number> {
  if (resolvePaymentMode(await db.platformSetting.findFirst({ orderBy: { updatedAt: "asc" } })) !== "OFF") return 0;
  return db.$executeRaw`
    UPDATE bookings
    SET "depositCents" = 0, "remainingCents" = "totalPriceCents", "commissionCollectedCents" = 0, "paymentFeeCents" = 0,
        status = CASE WHEN status = 'PENDING_PAYMENT' THEN 'CONFIRMED' ELSE status END, "updatedAt" = NOW()
    WHERE "paymentStatus" = 'PENDING' AND status IN ('PENDING_PAYMENT', 'CONFIRMED')
      AND ("depositCents" > 0 OR status = 'PENDING_PAYMENT')
      AND ("stripePaymentIntentId" IS NULL OR "stripePaymentIntentId" LIKE 'pi_mock_%')`;
}
