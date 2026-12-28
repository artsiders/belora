"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { billingKeys, useProSubscription, usePublicPricing } from "@/components/billing/billing-queries";
import { LoadError } from "@/components/ui/load-error";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { VAT_PERCENT } from "@/modules/billing/format";
import { euros } from "@/modules/shop/format";

const BACK = "/pro/settings/subscription";
const day = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(d);

function Skeleton() {
  return <div className="h-72 rounded-xl bg-neutral-100 animate-pulse" aria-busy="true" />;
}

function Checkout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const venueId = useEstablishment().currentEstablishment?.id;
  const [error, setError] = useState<string | null>(null);
  const subscription = useProSubscription(venueId);
  const pricing = usePublicPricing();
  const interval = params.get("interval") === "ANNUAL" ? "ANNUAL" : "MONTHLY";

  const pay = useMutation({
    mutationFn: async (outcome?: "accepted" | "refused") =>
      (await apiClient.post<{ url: string | null }>("/pro/subscription/checkout", { planId: params.get("plan"), interval, outcome })).data,
    onMutate: () => setError(null),
    onSuccess: ({ url }) => {
      if (url) return window.location.assign(url);
      queryClient.invalidateQueries({ queryKey: billingKeys.proSubscription(venueId) });
      toast.success("Votre forfait est enregistré.");
      router.push(BACK);
    },
    onError: (err: ApiErrorResponse) => setError(err.error),
  });

  if (subscription.isError || pricing.isError) {
    return (
      <LoadError
        message="Impossible de charger ce forfait."
        isRetrying={subscription.isFetching || pricing.isFetching}
        onRetry={() => {
          subscription.refetch();
          pricing.refetch();
        }}
      />
    );
  }
  if (!subscription.data || !pricing.data) return <Skeleton />;

  const sub = subscription.data;
  const plan = pricing.data.plans.find((p) => p.id === params.get("plan") && !p.isContactSales);
  if (!plan || !sub.billingAvailable) {
    return (
      <p className="text-base text-neutral-700">
        {plan ? "Le paiement en ligne de l'abonnement n'est pas encore ouvert." : "Ce forfait n'est plus proposé."}{" "}
        <Link href={BACK} className="font-semibold text-primary-700 underline underline-offset-2">
          Voir les forfaits
        </Link>
      </p>
    );
  }

  const isAnnual = interval === "ANNUAL";
  const netCents = isAnnual ? plan.annualPriceCents * 12 : plan.monthlyPriceCents;
  const vatCents = Math.round((netCents * VAT_PERCENT) / 100);
  const totalCents = netCents + vatCents;
  const isChange = sub.hasPaymentMethod && sub.state !== "canceled";
  const trialEnd = sub.state === "trialing" && sub.trialEndsAt ? new Date(sub.trialEndsAt) : null;
  const period = isAnnual ? "an" : "mois";

  return (
    <div className="space-y-5">
      <section className="p-5 sm:p-6 rounded-xl bg-white border border-neutral-200 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-950">{plan.name}</h2>
          <p className="text-sm text-neutral-600">{isAnnual ? "Payé une fois par an" : "Payé chaque mois"}</p>
        </div>
        <dl className="text-sm divide-y divide-neutral-200 border-y border-neutral-200">
          <div className="py-2.5 flex justify-between">
            <dt className="text-neutral-600">Prix hors taxes</dt>
            <dd className="num font-semibold text-neutral-950">{euros(netCents)}</dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-neutral-600">TVA ({VAT_PERCENT} %)</dt>
            <dd className="num font-semibold text-neutral-950">{euros(vatCents)}</dd>
          </div>
          <div className="py-2.5 flex justify-between text-base">
            <dt className="font-bold text-neutral-950">Total par {period}</dt>
            <dd className="num font-bold text-primary-700">{euros(totalCents)}</dd>
          </div>
        </dl>
        <p className="text-sm text-neutral-700">
          {trialEnd ? (
            <>
              <strong className="text-neutral-950">Rien à payer aujourd&apos;hui.</strong> Premier paiement le {day(trialEnd)}, à la fin de votre essai. Vous pouvez arrêter avant.
            </>
          ) : isChange ? (
            "Le changement est immédiat. La différence avec votre forfait actuel est calculée au prorata."
          ) : (
            `Paiement aujourd'hui, puis renouvellement chaque ${period}. Vous pouvez arrêter à tout moment, avec effet à la fin de la période payée.`
          )}
        </p>
      </section>

      {error && (
        <p role="alert" className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
          {error}
        </p>
      )}

      {pricing.data.paymentMode === "TEST" ? (
        <div className="rounded-xl border border-dashed border-neutral-400 p-5 space-y-4">
          <p className="text-sm text-neutral-700">
            <strong className="text-neutral-950">Paiement de test.</strong> Aucune somme n&apos;est débitée et aucune carte n&apos;est demandée. Choisissez la réponse de la banque.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button type="button" disabled={pay.isPending} onClick={() => pay.mutate("accepted")} className="btn btn-primary flex-1">
              {pay.isPending && pay.variables === "accepted" ? "Un instant..." : "Accepter le paiement"}
            </button>
            <button type="button" disabled={pay.isPending} onClick={() => pay.mutate("refused")} className="btn btn-outline flex-1">
              Refuser la carte
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={pay.isPending} onClick={() => pay.mutate(undefined)} className="btn btn-primary w-full">
          {pay.isPending ? "Un instant..." : isChange ? "Changer de forfait" : "Continuer vers le paiement"}
        </button>
      )}
      <Link href={BACK} className="btn btn-ghost w-full">
        Revenir aux forfaits
      </Link>
    </div>
  );
}

export default function SubscriptionCheckoutPage() {
  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-6">
      <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Vérifiez votre abonnement</h1>
      <Suspense fallback={<Skeleton />}>
        <Checkout />
      </Suspense>
    </div>
  );
}
