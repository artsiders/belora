"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { billingKeys, useProSubscription, usePublicPricing } from "@/components/billing/billing-queries";
import { SubscriptionStatusCard } from "@/components/pro-dashboard/subscription/subscription-status-card";
import { UsageMeters } from "@/components/pro-dashboard/subscription/usage-meters";
import { DirectBookingLinkCard } from "@/components/pro-dashboard/subscription/direct-booking-link-card";
import { PlanPicker } from "@/components/pro-dashboard/subscription/plan-picker";
import { commissionDetails } from "@/modules/billing/format";
import { ConfirmModal } from "@/components/ui/confirm-modal";

type RenewalAction = "stop" | "resume" | "simulate-refused" | "simulate-accepted";
const RENEWAL_DONE: Record<RenewalAction, string> = {
  stop: "Votre abonnement s'arrêtera à la fin de la période en cours.",
  resume: "Votre abonnement continue normalement.",
  "simulate-refused": "Paiement refusé simulé.",
  "simulate-accepted": "Paiement accepté simulé.",
};

/** Retour du paiement en ligne : message de confirmation puis nettoyage de l'URL. */
function CheckoutFeedback({ onSuccess }: { onSuccess: () => void }) {
  const searchParams = useSearchParams();
  const handled = useRef(false);
  useEffect(() => {
    const status = searchParams.get("checkout");
    if (!status || handled.current) return;
    handled.current = true;
    if (status === "success") {
      toast.success("Merci ! Votre abonnement est en cours d'activation.");
      onSuccess();
    } else if (status === "canceled") {
      toast("Souscription interrompue : aucun paiement n'a été effectué.");
    }
    window.history.replaceState(null, "", "/pro/settings/subscription");
  }, [searchParams, onSuccess]);
  return null;
}

export default function SubscriptionSettingsPage() {
  const queryClient = useQueryClient();
  const { currentEstablishment } = useEstablishment();
  const venueId = currentEstablishment?.id;
  const router = useRouter();
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
  const [isStopping, setIsStopping] = useState(false);

  const subscription = useProSubscription(venueId);
  const pricing = usePublicPricing();
  const hasError = subscription.isError || Boolean((subscription.data as { error?: string } | undefined)?.error);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: billingKeys.proSubscription(venueId) });

  const renewal = useMutation({
    mutationFn: async (action: RenewalAction) => {
      await apiClient.post("/pro/subscription/renewal", { action });
      return action;
    },
    onSuccess: (action) => toast.success(RENEWAL_DONE[action]),
    onError: (err: ApiErrorResponse) => toast.error(err.error),
    onSettled: () => {
      setIsStopping(false);
      invalidate();
    },
  });

  const portal = useMutation({
    mutationFn: async () => (await apiClient.post<{ url: string }>("/pro/subscription/portal")).data,
    onSuccess: (data) => window.location.assign(data.url),
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const commission = pricing.data?.commission;
  const commissionNote =
    commission && commission.mode !== "DISABLED"
      ? "Les réservations faites par ce lien ne sont jamais commissionnées."
      : "Vos clients réservent directement votre établissement.";

  return (
    <div className="p-4 sm:p-8 container mx-auto space-y-6">
      <Suspense fallback={null}>
        <CheckoutFeedback onSuccess={invalidate} />
      </Suspense>

      <div className="pb-4 border-b border-neutral-200">
        <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Abonnement</h1>
        <p className="text-sm sm:text-base text-neutral-500 mt-0.5">
          Votre forfait Prestalinea Pro, son utilisation et les conditions de commission.
        </p>
      </div>

      {hasError ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-800 text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden />
            <span>Impossible de charger votre abonnement.</span>
          </div>
          <button type="button" onClick={() => subscription.refetch()} className="btn btn-outline btn-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            Réessayer
          </button>
        </div>
      ) : (
        <>
          <SubscriptionStatusCard
            subscription={subscription.data}
            isLoading={subscription.isLoading || !venueId}
            onManageBilling={() => portal.mutate()}
            isOpeningBilling={portal.isPending}
            onStop={() => setIsStopping(true)}
            onResume={() => renewal.mutate("resume")}
            isSaving={renewal.isPending}
          />
          {subscription.data?.isTest && subscription.data.hasPaymentMethod && (
            <section className="p-5 rounded-xl border border-dashed border-neutral-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
              <p className="text-neutral-700">
                <strong className="text-neutral-950">Abonnement de test.</strong> Aucune somme n&apos;est débitée. Voyez ce qui se passe au prochain paiement.
              </p>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button type="button" disabled={renewal.isPending} onClick={() => renewal.mutate("simulate-refused")} className="btn btn-outline btn-sm">
                  Refuser le paiement
                </button>
                <button type="button" disabled={renewal.isPending} onClick={() => renewal.mutate("simulate-accepted")} className="btn btn-outline btn-sm">
                  Accepter le paiement
                </button>
              </div>
            </section>
          )}
          <ConfirmModal
            isOpen={isStopping}
            title="Arrêter l'abonnement ?"
            description="Vous gardez votre forfait jusqu'à la fin de la période en cours. Ensuite, vos clients ne pourront plus réserver en ligne ; vos données restent accessibles."
            confirmLabel="Arrêter l'abonnement"
            tone="danger"
            isPending={renewal.isPending}
            onConfirm={() => renewal.mutate("stop")}
            onClose={() => setIsStopping(false)}
          />
          <UsageMeters subscription={subscription.data} isLoading={subscription.isLoading || !venueId} />
        </>
      )}

      {currentEstablishment && (
        <DirectBookingLinkCard venueSlug={currentEstablishment.slug} commissionNote={commissionNote} />
      )}

      {commission && (
        <section className="p-5 sm:p-6 rounded-xl bg-white border border-neutral-200 shadow-2xs space-y-2">
          <h2 className="text-base font-bold text-neutral-950">Conditions de commission</h2>
          <ul className="space-y-1 text-sm text-neutral-600">
            {commissionDetails(commission).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      {!subscription.data?.isComplimentary && (
        <PlanPicker
          key={subscription.data?.interval ?? "none"}
          pricing={pricing.data}
          subscription={subscription.data}
          isLoading={pricing.isLoading || subscription.isLoading}
          hasError={pricing.isError}
          onRetry={() => pricing.refetch()}
          onSelect={(plan, interval) => {
            setPendingPlanId(plan.id);
            router.push(`/pro/settings/subscription/checkout?plan=${plan.id}&interval=${interval}`);
          }}
          pendingPlanId={pendingPlanId}
        />
      )}
    </div>
  );
}
