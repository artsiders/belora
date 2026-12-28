"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { cancellationTerms, PaymentBreakdown } from "@/components/payment/payment-breakdown";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { LoadError } from "@/components/ui/load-error";
import { euros, formatDayTime } from "@/modules/shop/format";
import type { PaymentPage } from "@/modules/booking/payment.service";

type Outcome = "accepted" | "refused";

/** Temps restant, à la seconde près. */
function useSecondsLeft(until: string | null): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return until && now !== null ? Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000)) : null;
}

export function PayClient({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const cameBack = searchParams.get("checkout");
  const [error, setError] = useState<string | null>(null);
  const [isAbandoning, setIsAbandoning] = useState(false);
  const key = ["payment", token];

  const { data: payment, isError, error: loadError, refetch, isFetching } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<{ payment: PaymentPage }>(`/payments/${token}`)).data.payment,
    // Retour de la banque : la confirmation peut arriver quelques secondes après le client
    refetchInterval: (q) => (cameBack === "success" && q.state.data?.state === "pending" ? 3000 : false),
    retry: (count, err) => (err as unknown as ApiErrorResponse).statusCode !== 404 && count < 2,
  });
  const secondsLeft = useSecondsLeft(payment?.state === "pending" ? payment.expiresAt : null);
  const isOver = secondsLeft === 0;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["account"] });
  };
  const pay = useMutation({
    mutationFn: async (outcome?: Outcome) => (await apiClient.post<{ url: string | null }>(`/payments/${token}`, { outcome })).data,
    onMutate: () => setError(null),
    onSuccess: ({ url }) => (url ? window.location.assign(url) : refresh()),
    onError: (err: ApiErrorResponse) => {
      setError(err.error);
      if (err.statusCode === 409) refresh();
    },
  });
  const abandon = useMutation({
    mutationFn: async () => apiClient.delete(`/payments/${token}`),
    onError: (err: ApiErrorResponse) => setError(err.error),
    onSettled: () => {
      setIsAbandoning(false);
      refresh();
    },
  });

  if (isError) {
    return (
      <div className="max-w-xl mx-auto">
        {(loadError as unknown as ApiErrorResponse).statusCode === 404 ? (
          <div className="py-10 text-center space-y-3">
            <h1 className="text-2xl font-bold text-neutral-950">Rendez-vous introuvable</h1>
            <p className="text-base text-neutral-600">Vérifiez que vous avez ouvert le lien complet.</p>
          </div>
        ) : (
          <LoadError message="Impossible de charger votre paiement." onRetry={() => refetch()} isRetrying={isFetching} />
        )}
      </div>
    );
  }
  if (!payment) {
    return (
      <div className="max-w-xl mx-auto space-y-4" aria-busy="true">
        <div className="h-9 w-72 rounded-lg bg-neutral-100 animate-pulse" />
        <div className="h-64 rounded-xl bg-neutral-100 animate-pulse" />
      </div>
    );
  }

  const { venue } = payment;
  const when = formatDayTime(payment.startTime, venue.timezone);
  const isDeposit = payment.remainingCents > 0;

  if (payment.state === "expired" || payment.state === "cancelled" || isOver) {
    const isCancelled = payment.state === "cancelled";
    return (
      <div className="max-w-xl mx-auto text-center space-y-6">
        <div className="space-y-3">
          <h1 className="font-display text-3xl sm:text-4xl text-neutral-950">{isCancelled ? "Ce rendez-vous est annulé" : "Votre créneau n'est plus réservé"}</h1>
          <p className="text-base text-neutral-700">
            {isCancelled
              ? payment.isRefunded
                ? `${euros(payment.onlineCents)} vous sont remboursés sur la carte utilisée, sous 5 à 10 jours.`
                : `Rendez-vous du ${when} chez ${venue.name}.`
              : "Le paiement n'a pas été terminé, donc le rendez-vous n'est pas confirmé. Si une somme a été débitée, elle vous est rendue automatiquement."}
          </p>
        </div>
        <Link href={`/book/${venue.slug}`} className="btn btn-primary">
          Choisir un nouveau créneau
        </Link>
      </div>
    );
  }

  const isPaid = payment.state === "paid";
  const isChecking = !isPaid && cameBack === "success";

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <header className={isPaid ? "text-center" : undefined}>
        {isPaid && <CheckCircle2 className="w-12 h-12 mx-auto mb-4 text-emerald-700" aria-hidden />}
        <h1 className="font-display text-3xl sm:text-4xl text-neutral-950 text-balance">
          {isPaid ? <>Votre <span className="whitespace-nowrap">rendez-vous</span> est confirmé</> : isDeposit ? "Payez l'acompte pour confirmer" : "Payez pour confirmer"}
        </h1>
        <p className="mt-3 text-base text-neutral-700">
          {isPaid ? (
            <>
              {venue.name} vous attend le <strong className="text-neutral-950">{when}</strong>.{payment.clientEmail && ` Un e-mail de confirmation part à ${payment.clientEmail}.`}
            </>
          ) : (
            <>
              Votre créneau est gardé encore{" "}
              <strong className="text-neutral-950 num">{secondsLeft === null ? "quelques minutes" : `${Math.floor(secondsLeft / 60)} min ${String(secondsLeft % 60).padStart(2, "0")} s`}</strong>. Il sera confirmé dès le paiement reçu.
            </>
          )}
        </p>
      </header>

      {searchParams.get("products") === "missing" && (
        <p role="alert" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          Vos produits n&apos;ont pas pu être réservés.{" "}
          <Link href={`/venue/${venue.slug}/shop`} className="font-semibold underline underline-offset-2">
            Ouvrir la boutique
          </Link>
        </p>
      )}

      <section className="rounded-xl border border-neutral-200 p-5 space-y-4 text-sm">
        <div>
          <h2 className="text-base font-bold text-neutral-950">{venue.name}</h2>
          <p className="text-neutral-600">{venue.address}</p>
          <p className="mt-2 text-neutral-900 font-semibold first-letter:uppercase">{when}</p>
          {payment.staffName && <p className="text-neutral-600">Avec {payment.staffName}</p>}
        </div>
        <ul className="border-t border-neutral-200 pt-3 space-y-1.5">
          {payment.services.map((s, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span className="text-neutral-700">
                {s.name} ({s.durationMinutes} min)
              </span>
              <span className="num font-semibold text-neutral-950 shrink-0">{euros(s.priceCents)}</span>
            </li>
          ))}
        </ul>
        <PaymentBreakdown onlineCents={payment.onlineCents} salonCents={payment.remainingCents} productsCents={payment.order?.totalCents ?? 0} isPaid={isPaid} />
        <p className="text-neutral-600">{cancellationTerms(payment.cancellationDelayHours, payment.onlineCents > 0, payment.startTime)}</p>
        <p className="text-neutral-500">Référence {payment.reference}</p>
      </section>

      {isPaid ? (
        <>
          {payment.isTest && payment.onlineCents > 0 && <p className="text-sm text-neutral-600 text-center">Paiement de test : aucune somme n&apos;a été débitée.</p>}
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <Link href="/account" className="btn btn-primary">
              Voir mes rendez-vous
            </Link>
            {payment.order && (
              <Link href={`/order/${payment.order.token}`} className="btn btn-outline">
                Voir mes produits
              </Link>
            )}
          </div>
        </>
      ) : isChecking ? (
        <p role="status" className="flex items-center justify-center gap-2 text-base text-neutral-700">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
          Nous vérifions votre paiement. Gardez cette page ouverte.
        </p>
      ) : (
        <div className="space-y-4">
          {(error || cameBack === "canceled") && (
            <p role="alert" className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
              {error ?? "Le paiement a été interrompu. Rien n'a été débité : vous pouvez réessayer."}
            </p>
          )}
          {!payment.canPay ? (
            <p className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Le paiement en ligne est momentanément indisponible.{venue.phone ? ` Appelez le salon au ${venue.phone}.` : " Contactez le salon."}
            </p>
          ) : payment.isTest ? (
            <div className="rounded-xl border border-dashed border-neutral-400 p-5 space-y-4">
              <p className="text-sm text-neutral-700">
                <strong className="text-neutral-950">Paiement de test.</strong> Aucune somme n&apos;est débitée et aucune carte n&apos;est demandée. Choisissez la réponse de la banque.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button type="button" disabled={pay.isPending} onClick={() => pay.mutate("accepted")} className="btn btn-primary flex-1">
                  {pay.isPending && pay.variables === "accepted" ? "Un instant..." : `Accepter ${euros(payment.onlineCents)}`}
                </button>
                <button type="button" disabled={pay.isPending} onClick={() => pay.mutate("refused")} className="btn btn-outline flex-1">
                  Refuser la carte
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <button type="button" disabled={pay.isPending} onClick={() => pay.mutate(undefined)} className="btn btn-primary w-full">
                {pay.isPending ? "Ouverture du paiement..." : `Payer ${euros(payment.onlineCents)}`}
              </button>
              <p className="text-sm text-neutral-600 text-center">Vous saisirez votre carte sur la page sécurisée de notre prestataire de paiement.</p>
            </div>
          )}
          <button type="button" onClick={() => setIsAbandoning(true)} className="btn btn-ghost w-full">
            Renoncer à ce rendez-vous
          </button>
        </div>
      )}

      <ConfirmModal
        isOpen={isAbandoning}
        title="Renoncer à ce rendez-vous ?"
        description="Le créneau sera proposé à d'autres clients. Rien ne vous sera débité."
        confirmLabel="Renoncer"
        tone="danger"
        isPending={abandon.isPending}
        onConfirm={() => abandon.mutate()}
        onClose={() => setIsAbandoning(false)}
      />
    </div>
  );
}
