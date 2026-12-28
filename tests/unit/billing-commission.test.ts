import type { PublicPlan } from "@/modules/billing/types";
import { describe, it, expect } from "vitest";
import {
  computeCommission,
  isBookingCommissionable,
  resolveCommissionRate,
  type CommissionPolicy,
} from "@/modules/billing/commission";
import { activeSubscriptionWhere, hasActiveAccess, resolveSubscriptionState, trialDaysLeft } from "@/modules/billing/subscription-state";
import { annualDiscountPercent, commissionFacts, planAudience, planExcess, planExtras, planWithRoom } from "@/modules/billing/format";

const policy: CommissionPolicy = {
  mode: "NEW_CLIENTS_ONLY",
  base: "BOOKING_TOTAL",
  minCents: 0,
  maxCents: null,
  paymentFeePercent: 0,
  paymentFeeFixedCents: 0,
};

describe("Commission d'acquisition", () => {
  it("ne commissionne qu'un nouveau client venu de la marketplace en mode NEW_CLIENTS_ONLY", () => {
    expect(isBookingCommissionable("NEW_CLIENTS_ONLY", "MARKETPLACE", true)).toBe(true);
    expect(isBookingCommissionable("NEW_CLIENTS_ONLY", "MARKETPLACE", false)).toBe(false);
    expect(isBookingCommissionable("NEW_CLIENTS_ONLY", "DIRECT_LINK", true)).toBe(false);
    expect(isBookingCommissionable("NEW_CLIENTS_ONLY", "IN_SALON", true)).toBe(false);
  });

  it("commissionne les habitués de la marketplace en mode ALL_MARKETPLACE, jamais le lien direct", () => {
    expect(isBookingCommissionable("ALL_MARKETPLACE", "MARKETPLACE", false)).toBe(true);
    expect(isBookingCommissionable("ALL_MARKETPLACE", "DIRECT_LINK", true)).toBe(false);
    expect(isBookingCommissionable("DISABLED", "MARKETPLACE", true)).toBe(false);
  });

  it("calcule sur le prix total et ne prélève en ligne que ce que couvre l'acompte", () => {
    const r = computeCommission(policy, {
      channel: "MARKETPLACE",
      isNewClient: true,
      totalCents: 10000,
      onlineCents: 1000,
      rate: 0.2,
    });
    expect(r.commissionCents).toBe(2000);
    expect(r.collectedCents).toBe(1000);
  });

  it("calcule sur le paiement en ligne si la base est ONLINE_PAYMENT", () => {
    const r = computeCommission({ ...policy, base: "ONLINE_PAYMENT" }, {
      channel: "MARKETPLACE",
      isNewClient: true,
      totalCents: 10000,
      onlineCents: 3000,
      rate: 0.1,
    });
    expect(r.commissionCents).toBe(300);
    expect(r.collectedCents).toBe(300);
  });

  it("applique minimum, plafond et frais de paiement", () => {
    const withMin = computeCommission({ ...policy, minCents: 500 }, {
      channel: "MARKETPLACE", isNewClient: true, totalCents: 1000, onlineCents: 0, rate: 0.1,
    });
    expect(withMin.commissionCents).toBe(500);
    expect(withMin.collectedCents).toBe(0);

    const capped = computeCommission({ ...policy, maxCents: 1500, paymentFeePercent: 0.015, paymentFeeFixedCents: 25 }, {
      channel: "MARKETPLACE", isNewClient: true, totalCents: 20000, onlineCents: 6000, rate: 0.2,
    });
    expect(capped.commissionCents).toBe(1500);
    expect(capped.paymentFeeCents).toBe(115);
    expect(capped.collectedCents).toBe(1500);
  });

  it("ne commissionne rien pour un habitué", () => {
    const r = computeCommission(policy, { channel: "MARKETPLACE", isNewClient: false, totalCents: 10000, onlineCents: 3000, rate: 0.2 });
    expect(r.commissionCents).toBe(0);
    expect(r.rate).toBe(0);
  });

  it("résout le taux : négocié valide > forfait > plateforme", () => {
    const now = new Date("2026-11-23T10:00:00Z");
    const base = { venueRate: null, venueRateUntil: null, planRate: null, platformRate: 0.018 };
    expect(resolveCommissionRate(base, now)).toBe(0.018);
    expect(resolveCommissionRate({ ...base, planRate: 0.15 }, now)).toBe(0.15);
    expect(resolveCommissionRate({ ...base, planRate: 0.15, venueRate: 0 }, now)).toBe(0);
    expect(
      resolveCommissionRate({ ...base, planRate: 0.15, venueRate: 0, venueRateUntil: new Date("2026-11-01") }, now)
    ).toBe(0.15);
  });
});

describe("État d'abonnement", () => {
  const now = new Date("2026-11-23T10:00:00Z");
  const sub = { status: "TRIALING" as const, trialEndsAt: new Date("2026-11-30"), currentPeriodEnd: null, isComplimentary: false };

  it("distingue essai en cours et essai expiré", () => {
    expect(resolveSubscriptionState(sub, now)).toBe("trialing");
    expect(resolveSubscriptionState({ ...sub, trialEndsAt: new Date("2026-11-20") }, now)).toBe("trial_expired");
    expect(hasActiveAccess("trial_expired")).toBe(false);
  });

  it("garde l'accès jusqu'à la fin de la période payée après résiliation", () => {
    expect(resolveSubscriptionState({ ...sub, status: "CANCELED", currentPeriodEnd: new Date("2026-12-01") }, now)).toBe("active");
    expect(resolveSubscriptionState({ ...sub, status: "CANCELED", currentPeriodEnd: new Date("2026-11-01") }, now)).toBe("canceled");
  });

  it("un forfait offert est toujours actif", () => {
    expect(resolveSubscriptionState({ ...sub, status: "CANCELED", isComplimentary: true }, now)).toBe("active");
  });

  it("compte les jours d'essai restants", () => {
    expect(trialDaysLeft(new Date("2026-11-30T10:00:00Z"), now)).toBe(7);
    expect(trialDaysLeft(new Date("2026-11-01"), now)).toBe(0);
  });

  it("produit un filtre de recherche sur l'abonnement", () => {
    expect(activeSubscriptionWhere(now).subscription.is.OR.length).toBeGreaterThan(0);
  });
});

describe("Textes de tarification", () => {
  it("n'annonce que la remise annuelle vraie pour tous les forfaits", () => {
    expect(annualDiscountPercent([{ monthlyPriceCents: 3900, annualPriceCents: 3100 }, { monthlyPriceCents: 6900, annualPriceCents: 5500 }])).toBe(20);
    expect(annualDiscountPercent([{ monthlyPriceCents: 1000, annualPriceCents: 1000 }])).toBe(0);
  });

  it("formule la commission selon le mode", () => {
    const c = { mode: "NEW_CLIENTS_ONLY" as const, base: "BOOKING_TOTAL" as const, defaultRate: 0.2, minCents: 0, maxCents: null, paymentFeePercent: 0, paymentFeeFixedCents: 0, defaultTrialDays: 14, salesContactEmail: null };
    const plans = [{ commissionRate: 0.2 }];
    expect(commissionFacts(c, plans)).toMatchObject({ free: "Vos clients habituels", amount: expect.stringMatching(/^20.% de son premier rendez-vous, soit 10.€ pour 50.€$/) });
    expect(commissionFacts({ ...c, maxCents: 500 }, plans)?.amount).toMatch(/soit 5.€/);
    expect(commissionFacts({ ...c, mode: "ALL_MARKETPLACE" }, plans)?.amount).toMatch(/^20.% du rendez-vous/);
    expect(commissionFacts(c, [{ commissionRate: 0.2 }, { commissionRate: 0.1 }])?.amount).toContain("selon le forfait");
    expect(commissionFacts({ ...c, mode: "DISABLED" }, plans)).toBeNull();
  });

  it("n'affiche sur une carte que ce qui la distingue des autres", () => {
    const plan = { includesShop: true, includesSmsReminders: false, commissionRate: 0.02, features: [] as string[] } as unknown as PublicPlan;
    expect(planExtras(plan, [plan, plan], "NEW_CLIENTS_ONLY")).toEqual([]);
    const basic = { ...plan, includesShop: false, commissionRate: 0 };
    expect(planExtras(plan, [plan, basic], "NEW_CLIENTS_ONLY")).toEqual(["Boutique en ligne", expect.stringMatching(/^Commission de 2.%$/)]);
    expect(planExtras(basic, [plan, basic], "NEW_CLIENTS_ONLY")).toEqual(["Sans commission"]);
  });

  it("annonce les cabines quand elles diffèrent, et propose le plus petit forfait suffisant", () => {
    const base = { includesShop: true, includesSmsReminders: false, commissionRate: 0, features: [] as string[] };
    const plan = (maxResources: number | null, monthlyPriceCents: number, isContactSales = false) =>
      ({ ...base, maxStaff: maxResources && maxResources / 2, maxResources, monthlyPriceCents, isContactSales }) as unknown as PublicPlan;
    const [solo, team, large] = [plan(2, 3900), plan(10, 6900), plan(null, 0, true)];
    const all = [large, team, solo];
    expect([solo, team, large].map((p) => planExtras(p, all, "DISABLED")[0])).toEqual([
      "Jusqu'à 2 cabines ou postes", "Jusqu'à 10 cabines ou postes", "Cabines et postes illimités",
    ]);
    expect(planWithRoom(all, { staff: 1, resources: 2 })).toBe(solo);
    expect(planWithRoom(all, { staff: 1, resources: 3 })).toBe(team);
    expect(planWithRoom(all, { staff: 2, resources: 0 })).toBe(team);
    expect(planWithRoom(all, { staff: 1, resources: 11 })).toBe(large);
    expect(planWithRoom([solo], { staff: 1, resources: 3 })).toBeNull();
    expect(planExcess(solo, { staff: 4, resources: 1 })).toEqual({ staff: 3, resources: 0 });
  });

  it("dit à qui s'adresse un forfait", () => {
    const [solo, team, large] = [{ maxStaff: 1 }, { maxStaff: 6 }, { maxStaff: null }];
    const all = [solo, team, large];
    expect(all.map((p) => planAudience(p, all))).toEqual(["En solo", "Équipe de 2 à 6", "7 personnes et plus"]);
    expect(planAudience(team, [team, large])).toBe("Jusqu'à 6 personnes");
    expect(planAudience({ maxStaff: 10 }, [team, { maxStaff: 10 }])).toBe("Équipe de 7 à 10");
  });
});
