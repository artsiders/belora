"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { ACTIVITIES_KEY } from "@/components/activities/use-activities";
import { FormInput, FormSelect, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { NumberField } from "@/components/ui/number-field";
import { activitySchema, type ActivityInput } from "@/lib/validations/activity.schema";
import type { AdminActivity } from "@/modules/activities/activity.service";
import { ACTIVITY_ICON_IDS, ACTIVITY_ICONS, activityIcon } from "@/modules/activities/icons";
import { ActivityIcon } from "@/components/activities/activity-icon";
import { HEALTH_ACTIVITY_RULES } from "@/modules/health/health";
import { VAT_OPTIONS } from "@/modules/activities/vat";

export const ADMIN_ACTIVITIES_KEY = ["admin", "activities"] as const;

function initial(a: AdminActivity | null, nextOrder: number): ActivityInput {
  return {
    name: a?.name ?? "",
    icon: activityIcon({ slug: a?.slug ?? "", icon: a?.icon }),
    isActive: a?.isActive ?? true,
    order: a?.order ?? nextOrder,
    vatRateBps: (a?.vatRateBps ?? 2000) as ActivityInput["vatRateBps"],
    commissionRate: a?.commissionRate ?? null,
    shopAllowed: a?.shopAllowed ?? true,
    clientNotes: a?.clientNotes ?? true,
    requiresApproval: a?.requiresApproval ?? false,
    isHealth: a?.isHealth ?? false,
  };
}

export function ActivityFormModal({ activity, nextOrder, onClose }: { activity: AdminActivity | null; nextOrder: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => initial(activity, nextOrder));
  const [showErrors, setShowErrors] = useState(false);
  const set = <K extends keyof ActivityInput>(key: K, value: ActivityInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const parsed = activitySchema.safeParse(form);
  const errors: Partial<Record<keyof ActivityInput, string>> = {};
  if (!parsed.success && showErrors) for (const i of parsed.error.issues) errors[i.path[0] as keyof ActivityInput] ??= i.message;

  const save = useMutation({
    mutationFn: async (input: ActivityInput) => (activity ? apiClient.patch(`/admin/activities/${activity.id}`, input) : apiClient.post("/admin/activities", input)),
    onSuccess: () => {
      toast.success(activity ? "Métier enregistré." : "Métier ajouté.");
      queryClient.invalidateQueries({ queryKey: ADMIN_ACTIVITIES_KEY });
      queryClient.invalidateQueries({ queryKey: ACTIVITIES_KEY });
      onClose();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={activity ? activity.name : "Ajouter un métier"}
      maxWidth="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Annuler
          </button>
          <button type="submit" form="activity-form" disabled={save.isPending} className="btn btn-dark">
            {save.isPending ? "Enregistrement..." : "Enregistrer"}
          </button>
        </>
      }
    >
      <form
        id="activity-form"
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          setShowErrors(true);
          if (parsed.success) save.mutate(parsed.data);
        }}
      >
        <FormInput label="Nom" required maxLength={60} placeholder="Ex : Prothésiste capillaire" value={form.name} error={errors.name} onChange={(e) => set("name", e.target.value)} />
        <fieldset>
          <legend className="text-sm font-semibold text-neutral-800 uppercase tracking-wider">Icône du filtre</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {ACTIVITY_ICON_IDS.map((id) => (
              <button
                key={id}
                type="button"
                title={ACTIVITY_ICONS[id]}
                aria-label={ACTIVITY_ICONS[id]}
                aria-pressed={form.icon === id}
                onClick={() => set("icon", id)}
                className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  form.icon === id ? "bg-neutral-900 border-neutral-900 text-white" : "bg-neutral-50 border-neutral-200 text-neutral-700 hover:border-neutral-400"
                }`}
              >
                <ActivityIcon id={id} />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="pt-5 border-t border-neutral-100">
          <ToggleSwitch
            label="Métier de santé"
            description={activity?.venueCount ? "Ne change plus : des établissements exercent déjà ce métier." : "Médecin, ostéopathe, kiné... L'app parle alors de cabinet et de patients."}
            checked={form.isHealth}
            disabled={Boolean(activity?.venueCount)}
            onChange={(v) => setForm((f) => (v ? { ...f, ...HEALTH_ACTIVITY_RULES, vatRateBps: 0, isHealth: true, icon: f.icon === "store" ? "health" : f.icon } : { ...f, isHealth: false, commissionRate: null, vatRateBps: 2000 }))}
          />
          {form.isHealth && (
            <p className="mt-3 text-sm text-neutral-700">
              Toujours appliqué : numéro RPPS vérifié par votre équipe avant la mise en ligne, aucune commission, ni avis, ni boutique, ni acompte, et aucun message libre du patient.
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormSelect
            label="TVA des prestations"
            helper="Chaque établissement peut choisir la sienne."
            options={VAT_OPTIONS}
            value={String(form.vatRateBps)}
            onChange={(e) => set("vatRateBps", Number(e.target.value) as ActivityInput["vatRateBps"])}
          />
          {!form.isHealth && <div className="space-y-1.5">
            <label htmlFor="activity-commission" className="block text-sm font-semibold text-neutral-800 uppercase tracking-wider">
              Commission rendez-vous
            </label>
            <NumberField id="activity-commission" label="Commission rendez-vous" factor={0.01} unit="%" nullable placeholder="Taux du forfait" value={form.commissionRate} invalid={Boolean(errors.commissionRate)} onChange={(v) => set("commissionRate", v)} />
            <p className={`text-sm ${errors.commissionRate ? "text-rose-600" : "text-neutral-500"}`}>{errors.commissionRate ?? "0 : aucune commission. Un taux négocié avec un salon reste prioritaire."}</p>
          </div>}
        </div>
        <div className="space-y-5 pt-5 border-t border-neutral-100">
          <ToggleSwitch label="Proposé" description="Visible à l'inscription et dans la recherche. Les établissements qui l'exercent déjà ne changent pas." checked={form.isActive} onChange={(v) => set("isActive", v)} />
          {!form.isHealth && (
            <>
          <ToggleSwitch label="Valider avant publication" description="Un nouvel établissement reste hors ligne jusqu'à votre accord, dans « Établissements »." checked={form.requiresApproval} onChange={(v) => set("requiresApproval", v)} />
          <ToggleSwitch label="Boutique en ligne" description="Désactivée, la vente en caisse reste possible." checked={form.shopAllowed} onChange={(v) => set("shopAllowed", v)} />
          <ToggleSwitch label="Message du client à la réservation" description="Champ libre. À désactiver si les clients risquent d'y écrire des informations de santé." checked={form.clientNotes} onChange={(v) => set("clientNotes", v)} />
            </>
          )}
        </div>
        <div className="space-y-1.5 sm:w-40">
          <p className="text-sm font-semibold text-neutral-800 uppercase tracking-wider">Position dans la liste</p>
          <NumberField label="Position dans la liste" value={form.order} invalid={Boolean(errors.order)} onChange={(v) => set("order", v ?? NaN)} />
        </div>
      </form>
    </Modal>
  );
}
