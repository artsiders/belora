/**
 * Formatage des montants et des règles commerciales pour l'affichage.
 * Fichier sans dépendance serveur : utilisable côté client.
 */
import type {
  BillingIntervalValue,
  EffectiveSubscriptionStateValue,
  PublicPlan,
  PublicPricing,
} from "./types";

/** TVA ajoutée au prix des forfaits. */
export const VAT_PERCENT = 20;

export const SUBSCRIPTION_STATE_LABELS: Record<EffectiveSubscriptionStateValue, string> = {
  trialing: "Essai en cours",
  active: "Actif",
  past_due: "Paiement en retard",
  trial_expired: "Essai terminé",
  canceled: "Résilié",
  none: "Sans abonnement",
};

export function formatPrice(cents: number, currency = "EUR"): string {
  const hasDecimals = cents % 100 !== 0;
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatRate(rate: number): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(rate * 100)} %`;
}

export function planMonthlyPrice(plan: Pick<PublicPlan, "monthlyPriceCents" | "annualPriceCents">, interval: BillingIntervalValue) {
  return interval === "ANNUAL" ? plan.annualPriceCents : plan.monthlyPriceCents;
}

/** Remise annuelle garantie sur tous les forfaits remisés, arrondie en dessous (0 si aucune). */
export function annualDiscountPercent(plans: Pick<PublicPlan, "monthlyPriceCents" | "annualPriceCents">[]): number {
  const discounts = plans
    .filter((p) => p.monthlyPriceCents > 0 && p.annualPriceCents < p.monthlyPriceCents)
    .map((p) => Math.floor((1 - p.annualPriceCents / p.monthlyPriceCents) * 100));
  return discounts.length ? Math.min(...discounts) : 0;
}

/**
 * À qui s'adresse le forfait, en se comparant aux autres : « En solo », « Équipe de 2 à 6 »...
 * Le salon se reconnaît sans avoir à connaître le nom du forfait.
 */
export function planAudience(plan: PlanSize, plans: PlanSize[]): string {
  const smaller = plans.map((p) => p.maxStaff).filter((n): n is number => n !== null && (plan.maxStaff === null || n < plan.maxStaff));
  const from = smaller.length ? Math.max(...smaller) + 1 : 1;
  if (plan.maxStaff === null) return from === 1 ? "Toutes les équipes" : `${from} personnes et plus`;
  if (plan.maxStaff === 1) return "En solo";
  if (from === 1) return `Jusqu'à ${plan.maxStaff} personnes`;
  return from >= plan.maxStaff ? `Équipe de ${plan.maxStaff}` : `Équipe de ${from} à ${plan.maxStaff}`;
}

type PlanSize = Pick<PublicPlan, "maxStaff">;

const sameRate = (plans: Pick<PublicPlan, "commissionRate">[]) => plans.every((p) => p.commissionRate === plans[0]?.commissionRate);

/** La commission en deux cas concrets : quand on ne paie rien, quand on paie. Vide si aucune commission. */
export function commissionFacts(
  commission: PublicPricing["commission"],
  plans: Pick<PublicPlan, "commissionRate">[]
): { free: string; paid: string; amount: string } | null {
  const rate = plans[0]?.commissionRate ?? commission.defaultRate;
  if (commission.mode === "DISABLED" || (sameRate(plans) && rate <= 0)) return null;
  const isNewOnly = commission.mode === "NEW_CLIENTS_ONLY";
  const what = isNewOnly ? "de son premier rendez-vous" : "du rendez-vous";
  const due = sameRate(plans) ? exampleDueCents(commission, rate) : null;
  return {
    free: isNewOnly ? "Vos clients habituels" : "Réservation par votre lien ou votre agenda",
    paid: isNewOnly ? "Un nouveau client trouvé grâce à Prestalinea" : "Réservation depuis la recherche Prestalinea",
    amount: !sameRate(plans)
      ? `Un pourcentage ${what}, selon le forfait`
      : `${formatRate(rate)} ${what}${due === null ? "" : `, soit ${formatPrice(due)} pour ${formatPrice(EXAMPLE_PRICE_CENTS)}`}`,
  };
}

const EXAMPLE_PRICE_CENTS = 5000;

/** Commission due sur la prestation d'exemple, minimum et plafond compris. */
function exampleDueCents(commission: PublicPricing["commission"], rate: number): number | null {
  if (commission.base !== "BOOKING_TOTAL") return null;
  return Math.min(Math.max(Math.round(EXAMPLE_PRICE_CENTS * rate), commission.minCents), commission.maxCents ?? Infinity);
}

/** Explication détaillée des règles (page tarifs, FAQ, espace pro). */
export function commissionDetails(commission: PublicPricing["commission"]): string[] {
  if (commission.mode === "DISABLED") {
    return ["Prestalinea ne prélève aucune commission sur les rendez-vous : seul l'abonnement est facturé."];
  }
  const lines: string[] = [];
  lines.push(
    commission.mode === "NEW_CLIENTS_ONLY"
      ? "La commission ne s'applique qu'à la première réservation d'un client qui n'est pas encore dans votre fichier et qui vous a trouvé sur Prestalinea."
      : "La commission s'applique aux réservations faites depuis la recherche et les pages Prestalinea."
  );
  lines.push(
    "Les rendez-vous pris via votre propre lien de réservation (site, réseaux sociaux) ou saisis dans votre agenda ne sont jamais commissionnés."
  );
  lines.push(
    commission.base === "BOOKING_TOTAL"
      ? "Elle est calculée sur le prix total de la prestation."
      : "Elle est calculée sur le montant réglé en ligne par le client."
  );
  if (commission.minCents > 0 || commission.maxCents !== null) {
    const parts = [];
    if (commission.minCents > 0) parts.push(`minimum ${formatPrice(commission.minCents)}`);
    if (commission.maxCents !== null) parts.push(`plafonnée à ${formatPrice(commission.maxCents)}`);
    lines.push(`Par réservation : ${parts.join(", ")}.`);
  }
  if (commission.paymentFeePercent > 0 || commission.paymentFeeFixedCents > 0) {
    const fee = [
      commission.paymentFeePercent > 0 ? formatRate(commission.paymentFeePercent) : null,
      commission.paymentFeeFixedCents > 0 ? formatPrice(commission.paymentFeeFixedCents) : null,
    ]
      .filter(Boolean)
      .join(" + ");
    lines.push(`Frais de paiement en ligne : ${fee} par transaction.`);
  }
  return lines;
}

export interface PlanUsage {
  staff: number;
  resources: number;
}

const over = (used: number, max: number | null) => (max === null ? 0 : Math.max(0, used - max));

/** Collaborateurs, cabines et postes en trop pour ce forfait (0 si tout tient). */
export function planExcess(plan: Pick<PublicPlan, "maxStaff" | "maxResources">, used: PlanUsage): PlanUsage {
  return { staff: over(used.staff, plan.maxStaff), resources: over(used.resources, plan.maxResources) };
}

/** « 2 collaborateurs », « 1 cabine ou poste » : ce qu'il faut retirer pour tenir dans un forfait. */
export const staffCount = (n: number) => `${n} collaborateur${n > 1 ? "s" : ""}`;
export const resourceCount = (n: number) => (n > 1 ? `${n} cabines ou postes` : "1 cabine ou poste");

/** Le forfait le moins cher où tout tient ; à défaut, celui sur devis. */
export function planWithRoom(plans: PublicPlan[], needed: PlanUsage): PublicPlan | null {
  const fitting = plans.filter((p) => {
    const excess = planExcess(p, needed);
    return excess.staff === 0 && excess.resources === 0;
  });
  const priced = fitting.filter((p) => !p.isContactSales).sort((a, b) => a.monthlyPriceCents - b.monthlyPriceCents);
  return priced[0] ?? fitting[0] ?? null;
}

function resourcesLabel(max: number | null): string {
  if (max === null) return "Cabines et postes illimités";
  if (max === 0) return "Sans cabine ni poste";
  return max === 1 ? resourceCount(1) : `Jusqu'à ${resourceCount(max)}`;
}

/** Ce qui distingue ce forfait des autres, en plus de la taille : rien si tous offrent la même chose. */
export function planExtras(plan: PublicPlan, plans: PublicPlan[], mode: PublicPricing["commission"]["mode"]): string[] {
  const extras: string[] = [];
  if (plans.some((p) => p.maxResources !== plan.maxResources)) extras.push(resourcesLabel(plan.maxResources));
  if (plan.includesShop && plans.some((p) => !p.includesShop)) extras.push("Boutique en ligne");
  if (plan.includesSmsReminders && plans.some((p) => !p.includesSmsReminders)) extras.push("Rappels par SMS");
  if (mode !== "DISABLED" && !sameRate(plans)) {
    extras.push(plan.commissionRate > 0 ? `Commission de ${formatRate(plan.commissionRate)}` : "Sans commission");
  }
  return [...extras, ...plan.features];
}
