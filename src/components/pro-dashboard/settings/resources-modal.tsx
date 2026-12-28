"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useProSubscription, usePublicPricing } from "@/components/billing/billing-queries";
import { FormInput, FormSelect } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { apiClient } from "@/lib/api-client";
import type { ProResource } from "@/lib/data/pro-mock-data";
import { resourceSchema, type ResourceInput } from "@/lib/validations/service.schema";
import { formatPrice, planForResources, planMonthlyPrice } from "@/modules/billing/format";
import type { VenueSubscriptionSummary } from "@/modules/billing/types";

const TYPES = ["Cabine", "Fauteuil", "Bac", "Table", "Poste"];

function errorMessage(err: unknown, fallback: string) {
  const message = err && typeof err === "object" && "error" in err ? (err as { error: unknown }).error : null;
  return typeof message === "string" ? message : fallback;
}

function ResourceForm({ initial, isPending, onSubmit, onCancel }: {
  initial?: ResourceInput;
  isPending: boolean;
  onSubmit: (input: ResourceInput) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState(initial?.type ?? TYPES[0]);
  const [error, setError] = useState<string>();
  const types = TYPES.includes(type) ? TYPES : [type, ...TYPES];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = resourceSchema.safeParse({ name, type });
        setError(parsed.success ? undefined : parsed.error.issues[0]?.message);
        if (parsed.success) onSubmit(parsed.data);
      }}
      className="space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormInput label="Nom" placeholder="Ex : Cabine 1" value={name} onChange={(e) => setName(e.target.value)} error={error} />
        <FormSelect label="Type" value={type} onChange={(e) => setType(e.target.value)} options={types.map((t) => ({ value: t, label: t }))} />
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn btn-outline btn-sm">
            <X className="w-4 h-4" aria-hidden />
            <span>Annuler</span>
          </button>
        )}
        <button type="submit" disabled={isPending} className="btn btn-primary btn-sm">
          {initial ? <Check className="w-4 h-4" aria-hidden /> : <Plus className="w-4 h-4" aria-hidden />}
          <span>{initial ? "Enregistrer" : "Ajouter"}</span>
        </button>
      </div>
    </form>
  );
}

/** Remplace le formulaire d'ajout quand le forfait n'en permet plus : pourquoi, et quoi faire. */
function LimitReached({ subscription }: { subscription: VenueSubscriptionSummary }) {
  const pricing = usePublicPricing();
  const { plan, usage, hasAccess, isComplimentary, billingAvailable } = subscription;
  const next = hasAccess ? planForResources(pricing.data?.plans ?? [], usage.resources.used + 1) : null;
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
              ? `Le forfait ${next.name} en comprend ${next.maxResources ?? "autant que vous voulez"}, pour ${formatPrice(planMonthlyPrice(next, interval), next.currency)} HT par mois.`
              : "Pour en ajouter, contactez l'équipe Prestalinea."}
          </>
        ) : (
          <>
            <strong className="text-neutral-950">Votre abonnement n&apos;est plus actif.</strong> Choisissez un forfait pour ajouter une cabine ou un poste.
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
          <a href={`mailto:${email}?subject=${encodeURIComponent("Ajouter des cabines ou des postes")}`} className="btn btn-outline btn-sm">
            Nous écrire
          </a>
        )
      )}
    </div>
  );
}

export function ResourcesModal({ isOpen, onClose, resources, isError, onRetry }: {
  isOpen: boolean;
  onClose: () => void;
  resources: ProResource[];
  isError: boolean;
  onRetry: () => void;
}) {
  const queryClient = useQueryClient();
  // En cas d'échec, le formulaire reste ouvert : le serveur vérifie la limite de toute façon
  const { data: subscription } = useProSubscription(useEstablishment().currentEstablishment?.id);
  const limit = subscription?.usage.resources.limit ?? null;
  const isBlocked = Boolean(subscription?.plan) && (!subscription!.hasAccess || (limit !== null && resources.length >= limit));
  const [editingId, setEditingId] = useState<string | null>(null);
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["pro", "resources"] });
    queryClient.invalidateQueries({ queryKey: ["pro", "services"] });
    queryClient.invalidateQueries({ queryKey: ["pro", "subscription"] });
  };

  const save = useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ResourceInput }) =>
      id ? apiClient.patch(`/pro/resources/${id}`, input) : apiClient.post("/pro/resources", input),
    onSuccess: (_, { id }) => {
      setEditingId(null);
      refresh();
      toast.success(id ? "Modification enregistrée" : "Ajouté à votre agenda");
    },
    onError: (err) => toast.error(errorMessage(err, "L'enregistrement a échoué. Réessayez.")),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/pro/resources/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Retiré de votre agenda");
    },
    onError: (err) => toast.error(errorMessage(err, "La suppression a échoué. Réessayez.")),
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cabines et postes"
      description="Indiquez ensuite, dans chaque prestation, si elle en a besoin."
      maxWidth="lg"
    >
      <div className="space-y-5">
        {isError ? (
          <div className="flex items-center justify-between gap-3 text-sm text-rose-700">
            <span>Impossible de charger vos cabines.</span>
            <button type="button" onClick={onRetry} className="btn btn-outline btn-sm">Réessayer</button>
          </div>
        ) : resources.length === 0 ? (
          <p className="text-sm text-neutral-500">Aucune cabine pour le moment.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {resources.map((r) => (
              <li key={r.id} className="py-3">
                {editingId === r.id ? (
                  <ResourceForm
                    initial={{ name: r.name, type: r.typeLabel ?? TYPES[0] }}
                    isPending={save.isPending}
                    onSubmit={(input) => save.mutate({ id: r.id, input })}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-neutral-900">{r.name}</p>
                      <p className="text-sm text-neutral-500">{r.typeLabel}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => setEditingId(r.id)} aria-label={`Modifier ${r.name}`} className="btn btn-outline btn-sm">
                        <Pencil className="w-4 h-4" aria-hidden />
                      </button>
                      <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(r.id)} aria-label={`Retirer ${r.name}`} className="btn btn-outline btn-sm">
                        <Trash2 className="w-4 h-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {!isError && (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-neutral-900">Ajouter une cabine ou un poste</h3>
              {limit !== null && (
                <span className="text-sm text-neutral-500 num">
                  {resources.length} sur {limit}
                </span>
              )}
            </div>
            {isBlocked ? (
              <LimitReached subscription={subscription!} />
            ) : (
              // Vidé après chaque ajout
              <ResourceForm key={resources.length} isPending={save.isPending} onSubmit={(input) => save.mutate({ input })} />
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
