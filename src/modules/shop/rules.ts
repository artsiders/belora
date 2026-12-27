import type { PlatformShopSettings, VenueShopSettings } from "./settings";

/** Règles de la boutique — fonctions pures, testables sans base. */

const HOUR = 3_600_000;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Premier terme interdit présent dans les textes (mot entier, accents et pluriel simple ignorés). */
export function findBlockedTerm(texts: (string | null | undefined)[], terms: string[]): string | null {
  const haystack = ` ${texts.map((t) => normalize(t ?? "")).join(" ")} `;
  return (
    terms.find((term) => {
      const words = normalize(term);
      if (!words) return false;
      const pattern = words.split(" ").map((w) => `${w}s?`).join(" ");
      return new RegExp(` ${pattern} `).test(haystack);
    }) ?? null
  );
}

/** Unités vendables en ligne. null = stock non suivi, donc sans limite. */
export function onlineStock(stock: number | null, safetyStock: number): number | null {
  return stock === null ? null : Math.max(0, stock - safetyStock);
}

export type StockHint = { kind: "SOLD_OUT" } | { kind: "LOW"; left: number } | { kind: "EXACT"; left: number } | null;

/** Ce que le client voit du stock, selon le choix du salon. */
export function stockHint(available: number | null, lowThreshold: number, display: VenueShopSettings["stockDisplay"]): StockHint {
  if (available === null) return null;
  if (available <= 0) return { kind: "SOLD_OUT" };
  if (display === "EXACT") return { kind: "EXACT", left: available };
  if (display === "LOW" && available <= lowThreshold) return { kind: "LOW", left: available };
  return null;
}

/** Quantité maximale d'un produit par commande. */
export function maxQuantity(
  available: number | null,
  productMax: number | null,
  settings: Pick<VenueShopSettings, "maxUnitsPerProduct" | "maxUnitsPerOrder">
): number {
  return Math.max(0, Math.min(available ?? Infinity, productMax ?? settings.maxUnitsPerProduct, settings.maxUnitsPerOrder));
}

export function discountedPrice(unitPriceCents: number, percent: number): number {
  return Math.round((unitPriceCents * (100 - percent)) / 100);
}

/** Fenêtre de retrait : autour du rendez-vous s'il y en a un, sinon après le délai de préparation. */
export function pickupWindow(
  now: Date,
  bookingStart: Date | null,
  settings: Pick<VenueShopSettings, "prepHours" | "holdDays">
): { pickupFrom: Date; expiresAt: Date } {
  const pickupFrom = bookingStart ?? new Date(now.getTime() + settings.prepHours * HOUR);
  return { pickupFrom, expiresAt: new Date(pickupFrom.getTime() + settings.holdDays * 24 * HOUR) };
}

export interface ShopCommissionInput {
  channel: "MARKETPLACE" | "DIRECT_LINK" | "IN_SALON";
  isNewClient: boolean;
  negotiatedRate: number | null;
}

/** Taux figé à la commande : une modification ultérieure ne change pas les commandes déjà passées. */
export function shopCommissionRate(platform: PlatformShopSettings, input: ShopCommissionInput): number {
  const due =
    platform.commissionMode === "ALL" ||
    (platform.commissionMode === "MARKETPLACE" && input.channel === "MARKETPLACE") ||
    (platform.commissionMode === "NEW_CLIENTS" && input.channel === "MARKETPLACE" && input.isNewClient);
  return due ? input.negotiatedRate ?? platform.commissionRate : 0;
}

export function shopCommission(
  rate: number,
  collectedCents: number,
  limits: Pick<PlatformShopSettings, "commissionMinCents" | "commissionMaxCents">
): number {
  if (rate <= 0 || collectedCents <= 0) return 0;
  const raw = Math.max(Math.round(collectedCents * rate), limits.commissionMinCents);
  return Math.min(raw, limits.commissionMaxCents ?? Infinity, collectedCents);
}
