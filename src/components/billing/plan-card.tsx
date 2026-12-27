import type { BillingIntervalValue, PublicPlan } from "@/modules/billing/types";
import { formatPrice, planMonthlyPrice } from "@/modules/billing/format";

interface PlanCardProps {
  plan: PublicPlan;
  /** À qui il s'adresse (voir planAudience) : c'est le titre de la carte. */
  audience: string;
  interval: BillingIntervalValue;
  /** Bouton d'action (lien d'inscription, souscription, contact). */
  action: React.ReactNode;
  /** Mise en avant visuelle (par défaut : réglage du forfait). */
  highlighted?: boolean;
  /** Ce que ce forfait a de plus que les autres (voir planExtras). */
  extras?: string[];
}

/**
 * Carte de forfait (page tarifs et espace abonnement) : pour qui, combien, et ce qui distingue ce forfait.
 * Ce que tous les forfaits partagent se dit ailleurs, une seule fois.
 */
export function PlanCard({ plan, audience, interval, action, highlighted = plan.isHighlighted, extras = [] }: PlanCardProps) {
  const monthly = planMonthlyPrice(plan, interval);

  return (
    <article className={`p-6 sm:p-8 lg:p-6 xl:p-8 rounded-xl flex flex-col border bg-white ${highlighted ? "border-primary-600" : "border-neutral-200"}`}>
      <h3 className="text-xl lg:text-lg xl:text-xl font-bold text-neutral-950">{audience}</h3>
      <p className="mt-1 text-sm text-neutral-600">
        {plan.name}
        {plan.maxVenues !== 1 && (plan.maxVenues === null ? ", plusieurs salons" : `, jusqu'à ${plan.maxVenues} salons`)}
        {plan.isHighlighted && plan.highlightLabel && <span className="font-semibold text-primary-700">, {plan.highlightLabel.toLowerCase()}</span>}
      </p>
      {plan.description && <p className="mt-2 text-sm text-neutral-600">{plan.description}</p>}

      <div className="mt-6 mb-6">
        {plan.isContactSales ? (
          <p className="text-4xl font-bold text-neutral-950">Sur devis</p>
        ) : (
          <p className="flex items-baseline gap-1.5">
            <span className="text-4xl font-bold text-neutral-950 num">{formatPrice(monthly, plan.currency)}</span>
            <span className="text-base text-neutral-500">HT / mois</span>
          </p>
        )}
        <p className="mt-1 text-sm text-neutral-500">
          {plan.isContactSales
            ? "Selon la taille de votre groupe"
            : interval === "ANNUAL"
              ? `${formatPrice(monthly * 12, plan.currency)} HT facturés une fois par an`
              : "Sans engagement"}
        </p>
      </div>

      {extras.length > 0 && (
        <ul className="mb-6 space-y-2 text-sm text-neutral-700">
          {extras.map((extra) => (
            <li key={extra}>{extra}</li>
          ))}
        </ul>
      )}
      <div className="mt-auto">{action}</div>
    </article>
  );
}
