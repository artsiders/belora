"use client";

import { FormInput, FormSelect, FormTextarea, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { HEALTH_SECTORS, type HealthDetails, type HealthSector } from "@/modules/health/health";

interface HealthSectionProps {
  value: HealthDetails;
  savedRpps: string;
  isPending: boolean;
  error?: string;
  onChange: (value: HealthDetails) => void;
}

export function HealthSection({ value, savedRpps, isPending, error, onChange }: HealthSectionProps) {
  const set = <K extends keyof HealthDetails>(key: K, v: HealthDetails[K]) => onChange({ ...value, [key]: v });
  return (
    <div className="space-y-4">
      {isPending && (
        <p role="status" className="text-sm text-amber-800">
          {savedRpps ? "Notre équipe vérifie votre numéro RPPS. Votre fiche sera en ligne ensuite." : "Indiquez votre numéro RPPS : votre fiche sera en ligne après vérification."}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput label="Spécialité" placeholder="Ex : Médecine générale" maxLength={80} value={value.specialty} onChange={(e) => set("specialty", e.target.value)} />
        <FormInput
          label="Numéro RPPS"
          required
          inputMode="numeric"
          placeholder="11 chiffres"
          helper={!isPending && savedRpps && value.rpps !== savedRpps ? "Votre fiche sera hors ligne le temps de vérifier ce nouveau numéro." : "Vérifié par notre équipe, puis affiché sur votre fiche."}
          value={value.rpps}
          error={error}
          onChange={(e) => set("rpps", e.target.value.replace(/\D/g, "").slice(0, 11))}
        />
        <FormSelect
          label="Conventionnement"
          options={[{ value: "", label: "Non précisé" }, ...Object.entries(HEALTH_SECTORS).map(([v, label]) => ({ value: v, label }))]}
          value={value.sector ?? ""}
          onChange={(e) => set("sector", (e.target.value || null) as HealthSector | null)}
        />
        <FormInput label="Langues parlées" placeholder="Ex : Français, anglais" maxLength={120} value={value.languages} onChange={(e) => set("languages", e.target.value)} />
      </div>
      <FormTextarea label="Accès au cabinet" rows={2} maxLength={300} placeholder="Étage, ascenseur, accès en fauteuil, transports..." value={value.access} onChange={(e) => set("access", e.target.value)} />
      <ToggleSwitch label="Carte Vitale acceptée" checked={value.vitaleCard} onChange={(v) => set("vitaleCard", v)} />
    </div>
  );
}
