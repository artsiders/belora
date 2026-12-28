"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CalendarDays, CreditCard, Globe, ShoppingBag, Users } from "lucide-react";
import { BillingIntervalToggle } from "@/components/billing/billing-interval-toggle";
import { PlanCard } from "@/components/billing/plan-card";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { LoadError } from "@/components/ui/load-error";
import { annualDiscountPercent, commissionFacts, formatPrice, planAudience, planExtras } from "@/modules/billing/format";
import type { BillingIntervalValue, PublicPlan, PublicPricing } from "@/modules/billing/types";

interface ProPricingSectionProps {
  pricing: PublicPricing | undefined;
  isLoading: boolean;
  hasError: boolean;
  onRetry: () => void;
  /** Ouvre l'explication de la commission, dans les questions fréquentes. */
  onShowCommission: () => void;
}

function planActionHref(plan: PublicPlan, interval: BillingIntervalValue, salesEmail: string | null) {
  if (plan.isContactSales) {
    return salesEmail ? `mailto:${salesEmail}?subject=${encodeURIComponent(`Forfait ${plan.name}`)}` : "/help";
  }
  return `/register?role=pro&plan=${encodeURIComponent(plan.slug)}&interval=${interval}`;
}

function planActionLabel(plan: PublicPlan) {
  if (plan.isContactSales) return "Demander un devis";
  return plan.trialDays > 0 ? `Essayer ${plan.trialDays} jours` : "Choisir ce forfait";
}

/** Tarifs de la page /pro : le prix selon la taille de l'équipe. Les détails sont dans les questions fréquentes. */
export function ProPricingSection({ pricing, isLoading, hasError, onRetry, onShowCommission }: ProPricingSectionProps) {
  const [interval, setInterval] = useState<BillingIntervalValue>("MONTHLY");
  const plans = pricing?.plans ?? [];
  const discount = annualDiscountPercent(plans.filter((p) => !p.isContactSales));
  const priced = plans.filter((p) => !p.isContactSales && p.monthlyPriceCents > 0);
  const lowest = priced.length ? priced.reduce((a, b) => (b.monthlyPriceCents < a.monthlyPriceCents ? b : a)) : null;
  const facts = pricing ? commissionFacts(pricing.commission, plans) : null;
  // Seulement ce que tous les forfaits comprennent ; le reste figure sur les cartes concernées
  const included = [
    { icon: CalendarDays, label: "Agenda d'équipe" },
    { icon: Globe, label: "Réservation en ligne" },
    { icon: CreditCard, label: "Caisse" },
    { icon: Users, label: "Fichier clients" },
    ...(plans.every((p) => p.includesShop) ? [{ icon: ShoppingBag, label: "Vente de produits" }] : []),
    { icon: Bell, label: plans.length > 0 && plans.every((p) => p.includesSmsReminders) ? "Rappels e-mail et SMS" : "Rappels par e-mail" },
  ];
  const grid = `grid grid-cols-1 gap-6 lg:gap-4 xl:gap-6 ${plans.length === 2 ? "md:grid-cols-2" : plans.length === 1 ? "max-w-md" : "lg:grid-cols-3"}`;

  return (
    <section id="pricing" className="py-14 sm:py-20 lg:py-24 bg-white border-b border-primary-200/80 scroll-mt-16" aria-labelledby="pricing-heading">
      <div className="container-belora">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8">
          <div>
            <h2 id="pricing-heading" className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
              Tout pour gérer votre salon{lowest ? "," : "."}{" "}
              {lowest && <span className="text-primary-600">dès {formatPrice(lowest.monthlyPriceCents, lowest.currency)} HT par mois.</span>}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-neutral-600">
              Les mêmes outils pour tous. Le prix dépend de la taille de votre salon.
            </p>
          </div>
          {discount > 0 && (
            <BillingIntervalToggle value={interval} onChange={setInterval} annualDiscountPercent={discount} className="shrink-0 self-start sm:self-auto" />
          )}
        </div>

        {hasError ? (
          <LoadError message="Les tarifs ne peuvent pas être affichés." onRetry={onRetry} />
        ) : isLoading ? (
          <div className={grid}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="p-6 sm:p-8 rounded-xl border border-neutral-200 bg-white space-y-6">
                <InlineSkeleton width="w-40" height="h-7" />
                <InlineSkeleton width="w-28" height="h-10" />
                <InlineSkeleton width="w-full" height="h-12" />
              </div>
            ))}
          </div>
        ) : plans.length === 0 ? (
          <p className="text-base text-neutral-600">Nos forfaits sont en cours de mise à jour. Contactez-nous pour connaître nos conditions.</p>
        ) : (
          <>
            <ul className="mb-8 grid grid-cols-2 sm:grid-cols-3 lg:flex lg:justify-between gap-x-6 gap-y-4" aria-label="Compris dans tous les forfaits">
              {included.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2 text-sm font-medium text-neutral-900">
                  <Icon className="w-5 h-5 text-primary-600 shrink-0" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
            <div className={grid}>
              {plans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  audience={planAudience(plan, plans)}
                  interval={interval}
                  extras={pricing ? planExtras(plan, plans, pricing.commission.mode) : []}
                  action={
                    <Link
                      href={planActionHref(plan, interval, pricing?.commission.salesContactEmail ?? null)}
                      className={`btn btn-lg btn-block ${plan.isHighlighted ? "btn-primary" : "btn-outline"}`}
                    >
                      {planActionLabel(plan)}
                    </Link>
                  }
                />
              ))}
            </div>
            {facts ? (
              <div className="mt-10">
                <h3 className="text-base font-bold text-neutral-950">Et la commission ?</h3>
                <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm sm:text-base">
                  <div>
                    <dt className="text-neutral-600">{facts.free}</dt>
                    <dd className="font-semibold text-neutral-950">0 €</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-600">{facts.paid}</dt>
                    <dd className="font-semibold text-neutral-950">{facts.amount}</dd>
                  </div>
                </dl>
                <a href="#commission" onClick={onShowCommission} className="mt-4 inline-block text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
                  Voir les règles en détail
                </a>
              </div>
            ) : (
              <p className="mt-8 text-sm sm:text-base text-neutral-600">Aucune commission sur vos rendez-vous.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
