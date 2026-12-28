import Link from "next/link";
import { useProSubscription, usePublicPricing } from "@/components/billing/billing-queries";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { formatPrice, planMonthlyPrice, planWithRoom } from "@/modules/billing/format";
import type { PublicPlan, VenueSubscriptionSummary } from "@/modules/billing/types";

type LimitKind = "staff" | "resources";

const WORDS: Record<LimitKind, { add: string; subject: string; accepts: (plan: PublicPlan) => string }> = {
  staff: {
    add: "un collaborateur",
    subject: "Ajouter des collaborateurs",
    accepts: (p) => (p.maxStaff === null ? "n'a pas de limite" : `accepte jusqu'à ${p.maxStaff} personnes`),
  },
  resources: {
    add: "une cabine ou un poste",
    subject: "Ajouter des cabines ou des postes",
    accepts: (p) => (p.maxResources === null ? "n'a pas de limite" : `en comprend ${p.maxResources}`),
  },
};

/** Le forfait permet-il un ajout de plus ? En cas d'échec, l'écran reste ouvert : le serveur vérifie de toute façon. */
export function usePlanLimit(kind: LimitKind, used: number) {
  const { data: subscription } = useProSubscription(useEstablishment().currentEstablishment?.id);
  const limit = subscription?.usage[kind].limit ?? null;
  const isBlocked = Boolean(subscription?.plan) && (!subscription!.hasAccess || (limit !== null && used >= limit));
  return { subscription, limit, isBlocked };
}

/** Remplace le formulaire d'ajout quand le forfait n'en permet plus : pourquoi, et quoi faire. */
export function PlanLimitNotice({ kind, subscription }: { kind: LimitKind; subscription: VenueSubscriptionSummary }) {
  const pricing = usePublicPricing();
  const { plan, usage, hasAccess, isComplimentary, billingAvailable } = subscription;
  const words = WORDS[kind];
  const needed = { staff: usage.staff.used, resources: usage.resources.used };
  needed[kind] += 1;
  const next = hasAccess ? planWithRoom(pricing.data?.plans ?? [], needed) : null;
  const email = pricing.data?.commission.salesContactEmail;
  const interval = subscription.interval ?? "MONTHLY";
  const canChoose = billingAvailable && !isComplimentary;

  return (
    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 space-y-3 text-sm text-neutral-700">
      <p>
        {hasAccess ? (
          <>
            <strong className="text-neutral-950">Votre forfait {plan?.name} est au complet.</strong>{" "}
            {next && !next.isContactSales
              ? `Le forfait ${next.name} ${words.accepts(next)}, pour ${formatPrice(planMonthlyPrice(next, interval), next.currency)} HT par mois.`
              : "Pour en ajouter, contactez l'équipe Prestalinea."}
          </>
        ) : (
          <>
            <strong className="text-neutral-950">Votre abonnement n&apos;est plus actif.</strong> Choisissez un forfait pour ajouter {words.add}.
          </>
        )}
      </p>
      {canChoose && (!hasAccess || (next && !next.isContactSales)) ? (
        <Link
          href={next && !next.isContactSales ? `/pro/settings/subscription/checkout?plan=${next.id}&interval=${interval}` : "/pro/settings/subscription"}
          className="btn btn-primary btn-sm"
        >
          {next ? `Passer à ${next.name}` : "Voir les forfaits"}
        </Link>
      ) : (
        email && (
          <a href={`mailto:${email}?subject=${encodeURIComponent(words.subject)}`} className="btn btn-outline btn-sm">
            Nous écrire
          </a>
        )
      )}
    </div>
  );
}
