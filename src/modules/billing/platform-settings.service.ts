import { db } from "@/lib/db";
import type { PlatformSetting } from "@prisma/client";
import type { PlatformBillingSettingsInput } from "@/lib/validations/billing.schema";
import type { CommissionPolicy } from "./commission";
import { livePaymentsReady } from "@/modules/booking/online-payment";

/** Paramètres plateforme (ligne unique, créée à la première lecture). */
export async function getPlatformSettings(): Promise<PlatformSetting> {
  const existing = await db.platformSetting.findFirst({ orderBy: { updatedAt: "asc" } });
  if (existing) return existing;
  return db.platformSetting.create({ data: {} });
}

export function toCommissionPolicy(setting: PlatformSetting): CommissionPolicy {
  return {
    mode: setting.commissionMode,
    base: setting.commissionBase,
    minCents: setting.commissionMinCents,
    maxCents: setting.commissionMaxCents,
    paymentFeePercent: setting.paymentFeePercent,
    paymentFeeFixedCents: setting.paymentFeeFixedCents,
  };
}

export async function updatePlatformSettings(input: PlatformBillingSettingsInput): Promise<PlatformSetting> {
  if (input.defaultPlanId) {
    const plan = await db.subscriptionPlan.findUnique({ where: { id: input.defaultPlanId } });
    if (!plan) throw new Error("Le forfait par défaut sélectionné est introuvable.");
    if (plan.isContactSales) throw new Error("Le forfait par défaut doit être accessible en inscription directe.");
  }
  if (input.paymentMode === "LIVE" && !livePaymentsReady()) {
    throw new Error("Le paiement réel ne peut pas être ouvert : les clés du compte de paiement ne sont pas installées sur le serveur.");
  }
  const current = await getPlatformSettings();
  const updated = await db.platformSetting.update({ where: { id: current.id }, data: input });
  if (current.paymentMode === "TEST" && input.paymentMode !== "TEST") await clearSimulatedPayments(updated.defaultTrialDays);
  return updated;
}

/** Fin des essais : aucun paiement simulé ne doit compter comme de l'argent reçu. */
async function clearSimulatedPayments(trialDays: number) {
  const trialEndsAt = new Date(Date.now() + trialDays * 24 * 3_600_000);
  const simulated = { stripeSubscriptionId: { startsWith: "sub_mock_" } };
  await db.$transaction([
    db.$executeRaw`
      UPDATE bookings SET "depositCents" = 0, "remainingCents" = "totalPriceCents", "paymentStatus" = 'PENDING',
        "stripePaymentIntentId" = NULL, "commissionCollectedCents" = 0, "paymentFeeCents" = 0, "updatedAt" = NOW()
      WHERE status = 'CONFIRMED' AND "paymentStatus" = 'SUCCEEDED' AND "stripePaymentIntentId" LIKE 'pi_mock_%'`,
    db.venueSubscription.updateMany({ where: { ...simulated, status: "TRIALING", trialEndsAt: { gt: new Date() } }, data: { stripeSubscriptionId: null, stripeCustomerId: null, cancelAtPeriodEnd: false } }),
    db.venueSubscription.updateMany({ where: simulated, data: { status: "TRIALING", trialEndsAt, currentPeriodEnd: null, stripeSubscriptionId: null, stripeCustomerId: null, cancelAtPeriodEnd: false } }),
    db.venue.updateMany({ where: { stripeAccountId: { startsWith: "acct_mock_" } }, data: { stripeAccountId: null, stripeChargesEnabled: false } }),
  ]);
}

/** Résumé public des règles de commission, utilisé par la page tarifs. */
export interface PublicCommissionSummary {
  mode: PlatformSetting["commissionMode"];
  base: PlatformSetting["commissionBase"];
  defaultRate: number;
  minCents: number;
  maxCents: number | null;
  paymentFeePercent: number;
  paymentFeeFixedCents: number;
  defaultTrialDays: number;
  salesContactEmail: string | null;
}

export function toPublicCommissionSummary(setting: PlatformSetting): PublicCommissionSummary {
  return {
    mode: setting.commissionMode,
    base: setting.commissionBase,
    defaultRate: setting.defaultCommissionRate,
    minCents: setting.commissionMinCents,
    maxCents: setting.commissionMaxCents,
    paymentFeePercent: setting.paymentFeePercent,
    paymentFeeFixedCents: setting.paymentFeeFixedCents,
    defaultTrialDays: setting.defaultTrialDays,
    salesContactEmail: setting.salesContactEmail,
  };
}
