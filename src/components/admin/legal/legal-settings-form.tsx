"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import { SaveBar } from "@/components/pro-dashboard/establishment/settings/save-bar";
import { SettingsCard } from "@/components/pro-dashboard/establishment/settings/settings-card";
import { FormInput, FormTextarea } from "@/components/pro-dashboard/ui/form-controls";
import { useSettingsForm } from "@/components/shop/use-settings-form";
import { Alert } from "@/components/ui/alert";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { LEGAL_DOCUMENT_IDS, LEGAL_DOCUMENTS, LEGAL_FIELD_IDS, LEGAL_FIELDS, legalSettingsSchema, missingLegalFields, type LegalSettings } from "@/modules/legal/legal";
import type { LegalData } from "@/modules/legal/legal.service";

export const ADMIN_LEGAL_KEY = ["admin", "legal"] as const;

/** Remonter avec une `key` pour repartir des valeurs enregistrées. */
export function LegalSettingsForm({ settings }: { settings: LegalSettings }) {
  const queryClient = useQueryClient();
  const { form, set, isDirty, errors, errorCount, reset } = useSettingsForm<LegalSettings>(settings, legalSettingsSchema);
  const missing = missingLegalFields(form);

  const save = useMutation({
    mutationFn: async () => (await apiClient.patch<LegalData>("/admin/legal", form)).data,
    onSuccess: (data) => {
      queryClient.setQueryData<LegalData>(ADMIN_LEGAL_KEY, data);
      toast.success("Pages légales mises à jour.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  return (
    <form
      noValidate
      className="space-y-6 max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (isDirty && errorCount === 0) save.mutate();
      }}
    >
      <Alert
        variant="info"
        title="Textes à faire valider par un juriste avant l'ouverture au public"
        description={missing.length > 0 ? `Encore à renseigner : ${missing.join(", ")}. Les lignes incomplètes ne s'affichent pas sur le site.` : "Toutes les informations obligatoires sont renseignées."}
      />
      <SettingsCard id="company" icon={Building2} title="Société, hébergeur et médiateur" description="Repris automatiquement dans les trois pages.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LEGAL_FIELD_IDS.map((key) => (
            <FormInput key={key} label={LEGAL_FIELDS[key].label} required={LEGAL_FIELDS[key].required} type={key === "email" ? "email" : "text"} maxLength={200} value={form[key]} error={errors[key]} onChange={(e) => set(key, e.target.value)} />
          ))}
        </div>
      </SettingsCard>
      {LEGAL_DOCUMENT_IDS.map((id) => {
        const { title, path, text } = LEGAL_DOCUMENTS[id];
        return (
          <SettingsCard key={id} id={id} icon={FileText} title={title} description="« ## » pour un titre, « - » pour une puce, {societe} ou {email} pour reprendre un champ ci-dessus.">
            <FormTextarea label="Texte" rows={14} value={form[id] || text} error={errors[id]} onChange={(e) => set(id, e.target.value === text ? "" : e.target.value)} />
            <div className="flex flex-wrap gap-3">
              <Link href={path} target="_blank" className="btn btn-outline btn-sm">
                <ExternalLink className="w-4 h-4" />
                Voir la page
              </Link>
              {form[id] && (
                <button type="button" onClick={() => set(id, "")} className="btn btn-outline btn-sm">
                  Reprendre le texte de départ
                </button>
              )}
            </div>
          </SettingsCard>
        );
      })}
      <SaveBar isDirty={isDirty} isSaving={save.isPending} errorCount={errorCount} onReset={reset} onSave={() => save.mutate()} />
    </form>
  );
}
