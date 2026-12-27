import { describe, expect, it } from "vitest";
import {
  findBlockedTerm, maxQuantity, onlineStock, pickupWindow, shopCommission, shopCommissionRate, stockHint,
} from "@/modules/shop/rules";
import {
  platformShopFormSchema, readPlatformShopSettings, resolveVenueShopSettings, toVenueOverrides, venueShopFormSchema, venueShopSettingsSchema,
} from "@/modules/shop/settings";

const platform = (patch: Record<string, unknown> = {}) => readPlatformShopSettings(patch);

describe("réglages de la boutique", () => {
  it("part de valeurs par défaut complètes et valides", () => {
    expect(platformShopFormSchema.safeParse(readPlatformShopSettings(null)).success).toBe(true);
    expect(venueShopFormSchema.safeParse(resolveVenueShopSettings(platform(), null)).success).toBe(true);
  });

  it("le salon hérite de la plateforme tant qu'il n'a rien changé", () => {
    const p = platform({ venueDefaults: { holdDays: 14 } });
    expect(resolveVenueShopSettings(p, null).holdDays).toBe(14);
    expect(resolveVenueShopSettings(p, { holdDays: 3 }).holdDays).toBe(3);
  });

  it("un réglage verrouillé ignore le choix du salon et n'est pas conservé", () => {
    const p = platform({ venueDefaults: { holdDays: 14 }, lockedKeys: ["holdDays"] });
    expect(resolveVenueShopSettings(p, { holdDays: 3 }).holdDays).toBe(14);
    expect(toVenueOverrides(p, { ...resolveVenueShopSettings(p, null), holdDays: 3 })).toEqual({});
  });

  it("ne conserve que les écarts", () => {
    const p = platform();
    const form = { ...resolveVenueShopSettings(p, null), enabled: true, prepHours: 48 };
    expect(toVenueOverrides(p, form)).toEqual({ enabled: true, prepHours: 48 });
  });

  it("l'ouverture reste propre au salon, même si la plateforme la fournit ou la verrouille", () => {
    const p = platform({ venueDefaults: { enabled: true }, lockedKeys: ["enabled"] });
    expect(resolveVenueShopSettings(p, null).enabled).toBe(false);
    expect(resolveVenueShopSettings(p, { enabled: true }).enabled).toBe(true);
  });

  it("une valeur enregistrée invalide n'efface pas les autres", () => {
    const s = resolveVenueShopSettings(platform(), { holdDays: 9999, prepHours: 2 });
    expect(s.holdDays).toBe(7);
    expect(s.prepHours).toBe(2);
  });

  it("exige au moins un mode de retrait", () => {
    const s = { ...venueShopSettingsSchema.parse({}), pickupStandalone: false, pickupWithBooking: false };
    expect(venueShopFormSchema.safeParse(s).success).toBe(false);
  });
});

describe("règles de vente", () => {
  it("repère les termes interdits en mot entier, sans tenir compte des accents ni du pluriel", () => {
    const terms = ["médicament", "CBD", "complément alimentaire"];
    expect(findBlockedTerm(["Huile au cbd"], terms)).toBe("CBD");
    expect(findBlockedTerm(["MEDICAMENTS"], terms)).toBe("médicament");
    expect(findBlockedTerm(["Compléments alimentaires"], terms)).toBe("complément alimentaire");
    expect(findBlockedTerm(["Shampoing doux", null], terms)).toBeNull();
    expect(findBlockedTerm(["abcbde"], terms)).toBeNull();
  });

  it("calcule le stock et les quantités", () => {
    const s = { maxUnitsPerProduct: 5, maxUnitsPerOrder: 20 };
    expect(onlineStock(10, 2)).toBe(8);
    expect(onlineStock(1, 2)).toBe(0);
    expect(maxQuantity(null, null, s)).toBe(5);
    expect(maxQuantity(3, 10, s)).toBe(3);
    expect(stockHint(0, 3, "HIDDEN")).toEqual({ kind: "SOLD_OUT" });
    expect(stockHint(2, 3, "LOW")).toEqual({ kind: "LOW", left: 2 });
    expect(stockHint(9, 3, "LOW")).toBeNull();
  });

  it("aligne le retrait sur le rendez-vous ou sur la préparation", () => {
    const now = new Date("2027-01-01T10:00:00Z");
    const s = { prepHours: 24, holdDays: 7 };
    expect(pickupWindow(now, null, s).pickupFrom.toISOString()).toBe("2027-01-02T10:00:00.000Z");
    const start = new Date("2027-01-10T09:00:00Z");
    expect(pickupWindow(now, start, s)).toEqual({ pickupFrom: start, expiresAt: new Date("2027-01-17T09:00:00Z") });
  });

  it("n'applique la commission que dans les cas prévus", () => {
    const base = { channel: "MARKETPLACE", isNewClient: false, negotiatedRate: null } as const;
    expect(shopCommissionRate(platform(), base)).toBe(0);
    const p = platform({ commissionMode: "NEW_CLIENTS", commissionRate: 0.1 });
    expect(shopCommissionRate(p, base)).toBe(0);
    expect(shopCommissionRate(p, { ...base, isNewClient: true })).toBe(0.1);
    expect(shopCommissionRate(p, { ...base, isNewClient: true, negotiatedRate: 0 })).toBe(0);
    expect(shopCommissionRate(p, { ...base, isNewClient: true, channel: "DIRECT_LINK" })).toBe(0);
    expect(shopCommission(0.1, 5000, { commissionMinCents: 0, commissionMaxCents: 300 })).toBe(300);
    expect(shopCommission(0.1, 500, { commissionMinCents: 100, commissionMaxCents: null })).toBe(100);
    expect(shopCommission(0.1, 0, { commissionMinCents: 100, commissionMaxCents: null })).toBe(0);
  });
});
