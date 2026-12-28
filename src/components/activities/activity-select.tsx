"use client";

import { FormSelect } from "@/components/pro-dashboard/ui/form-controls";
import { useActivities } from "./use-activities";

interface ActivitySelectProps {
  value: string | null;
  onChange: (id: string | null) => void;
  required?: boolean;
  /** Métier actuel, affiché même s'il n'est plus proposé. */
  current?: { id: string; name: string } | null;
}

export function ActivitySelect({ value, onChange, required, current }: ActivitySelectProps) {
  const { data: activities = [], isError, refetch } = useActivities();
  const options = activities.map((a) => ({ value: a.id, label: a.name }));
  if (current && !options.some((o) => o.value === current.id)) options.unshift({ value: current.id, label: current.name });
  const selected = activities.find((a) => a.id === value);
  return (
    <div>
      <FormSelect label="Métier principal" required={required} placeholder="Choisir un métier" options={options} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
      {isError ? (
        <button type="button" onClick={() => refetch()} className="mt-1.5 text-sm text-rose-700 underline underline-offset-2 cursor-pointer">
          Les métiers n&apos;ont pas pu être chargés. Réessayer
        </button>
      ) : (
        selected?.requiresApproval &&
        selected.id !== current?.id && (
          <p className="mt-1.5 text-sm text-neutral-600">
            {selected.isHealth
              ? "Votre cabinet sera en ligne après vérification de votre numéro RPPS, à indiquer dans les réglages de l'établissement."
              : "Pour ce métier, notre équipe vérifie l'établissement avant sa mise en ligne."}
          </p>
        )
      )}
    </div>
  );
}
