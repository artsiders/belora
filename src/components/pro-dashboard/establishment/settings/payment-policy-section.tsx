"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { useAccess } from "@/contexts/pro-establishment-context";
import { FormInput, FormRadio } from "@/components/pro-dashboard/ui/form-controls";
import { computeOnlinePaymentCents } from "@/modules/booking/booking-policy";
import type { FormattedEstablishment } from "@/modules/pro/settings.service";

type PaymentFields = Pick<FormattedEstablishment, "onlinePaymentMode" | "depositScope" | "depositPercentage">;

interface PaymentPolicySectionProps {
  value: PaymentFields;
  paymentMode: FormattedEstablishment["paymentMode"];
  payouts: FormattedEstablishment["payouts"];
  onChange: <K extends keyof PaymentFields>(key: K, value: FormattedEstablishment[K]) => void;
}

const MODES: { value: PaymentFields["onlinePaymentMode"]; label: string; description: string }[] = [
  { value: "NONE", label: "Aucun paiement en ligne", description: "Le client réserve sans payer ; tout est réglé en salon." },
  { value: "DEPOSIT", label: "Acompte en ligne", description: "Une partie est réglée à la réservation, le solde en salon. Réduit les rendez-vous manqués." },
  { value: "FULL", label: "Paiement intégral en ligne", description: "La prestation est réglée en totalité à la réservation ; rien à encaisser en salon." },
];

const euro = (cents: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

/** Exemple chiffré : deux prestations, dont une sans acompte exigé. */
function Example({ value }: { value: PaymentFields }) {
  const services = [
    { priceCents: 8000, depositRequired: true, depositCents: 0 },
    { priceCents: 3000, depositRequired: false, depositCents: 0 },
  ];
  const online = computeOnlinePaymentCents(services, {
    mode: value.onlinePaymentMode,
    scope: value.depositScope,
    depositPercentage: value.depositPercentage,
  });
  return (
    <div className="rounded-lg bg-neutral-50 border border-neutral-200/80 p-4 text-sm text-neutral-700 space-y-1">
      <p className="font-semibold text-neutral-900">
        Exemple : coloration à 80 € (acompte exigé) + coupe à 30 € (sans acompte exigé)
      </p>
      <p>Réglé en ligne à la réservation : {euro(online)}</p>
      <p>Reste à encaisser en salon : {euro(11000 - online)}</p>
    </div>
  );
}

const PAYOUT_TEXT = {
  NONE: { title: "Aucun compte bancaire relié", text: "Reliez votre compte pour recevoir ce que vos clients paient en ligne.", action: "Relier mon compte" },
  INCOMPLETE: { title: "Dossier à terminer", text: "Il manque des informations pour vous verser l'argent. En attendant, vos rendez-vous se règlent au salon.", action: "Terminer mon dossier" },
  READY: { title: "Compte bancaire relié", text: "Ce que vos clients paient en ligne vous est versé sur ce compte.", action: null },
};

/** Où va l'argent payé en ligne. */
function PayoutStatus({ payouts, paymentMode }: Pick<PaymentPolicySectionProps, "payouts" | "paymentMode">) {
  const queryClient = useQueryClient();
  const { isManager } = useAccess();
  const setup = useMutation({
    mutationFn: async () => (await apiClient.post<{ url: string | null }>("/pro/payouts", {})).data,
    onSuccess: ({ url }) => {
      if (url) return window.location.assign(url);
      toast.success("Compte de test relié.");
      queryClient.invalidateQueries();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  const copy = PAYOUT_TEXT[payouts];
  return (
    <div className="rounded-lg border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
      <div>
        <p className="font-semibold text-neutral-900">{copy.title}</p>
        <p className="text-neutral-600">{copy.text}</p>
        {payouts === "NONE" && paymentMode === "LIVE" && <p className="text-neutral-600">Sans compte relié, vos rendez-vous se règlent au salon.</p>}
      </div>
      {copy.action && isManager && (
        <button type="button" onClick={() => setup.mutate()} disabled={setup.isPending} className="btn btn-outline btn-sm shrink-0">
          {setup.isPending ? "Ouverture..." : copy.action}
        </button>
      )}
    </div>
  );
}

export function PaymentPolicySection({ value, paymentMode, payouts, onChange }: PaymentPolicySectionProps) {
  return (
    <div className="space-y-5">
      {paymentMode === "TEST" && (
        <p className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          Paiement de test : vos clients voient les écrans de paiement, mais aucune somme n&apos;est débitée ni versée.
        </p>
      )}
      {paymentMode !== "OFF" && <PayoutStatus payouts={payouts} paymentMode={paymentMode} />}
      {paymentMode === "OFF" && (
        <p className="rounded-lg bg-neutral-50 border border-neutral-200/80 p-4 text-sm text-neutral-700">
          Le paiement en ligne n&apos;est pas encore ouvert. Vos rendez-vous sont confirmés directement et réglés au salon ; votre choix ci-dessous s&apos;appliquera à l&apos;ouverture.
        </p>
      )}
      <div className="space-y-3">
        {MODES.map((mode) => (
          <FormRadio
            key={mode.value}
            name="onlinePaymentMode"
            label={mode.label}
            description={mode.description}
            checked={value.onlinePaymentMode === mode.value}
            onChange={() => onChange("onlinePaymentMode", mode.value)}
          />
        ))}
      </div>

      {value.onlinePaymentMode === "DEPOSIT" && (
        <div className="space-y-4 ps-4 border-s-2 border-primary-200">
          <div className="max-w-xs">
            <FormInput
              type="number"
              label="Montant de l'acompte (%)"
              helper="Appliqué aux prestations sans montant d'acompte fixe"
              min={0}
              max={100}
              step={5}
              value={String(value.depositPercentage)}
              onChange={(e) => onChange("depositPercentage", Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)))}
            />
          </div>
          <div className="space-y-3">
            <p className="text-sm font-semibold text-neutral-800">Prestations concernées</p>
            <FormRadio
              name="depositScope"
              label="Uniquement les prestations qui exigent un acompte"
              description="Réglage prestation par prestation dans Gestion des prestations."
              checked={value.depositScope === "FLAGGED_SERVICES"}
              onChange={() => onChange("depositScope", "FLAGGED_SERVICES")}
            />
            <FormRadio
              name="depositScope"
              label="Toutes les prestations"
              description="Un montant fixe défini sur une prestation reste prioritaire."
              checked={value.depositScope === "ALL_SERVICES"}
              onChange={() => onChange("depositScope", "ALL_SERVICES")}
            />
          </div>
        </div>
      )}

      {value.onlinePaymentMode !== "NONE" && <Example value={value} />}
    </div>
  );
}
