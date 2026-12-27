"use client";

import { useState } from "react";

interface NumberFieldProps {
  id?: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Valeur enregistrée = valeur saisie × factor (100 pour des euros en centimes). */
  factor?: number;
  unit?: string;
  nullable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
}

/** Nombre avec unité, saisi à la virgule ou au point. NaN tant que la saisie n'est pas un nombre. */
export function NumberField({ id, label, value, onChange, factor = 1, unit, nullable, placeholder, disabled, invalid }: NumberFieldProps) {
  const display = (v: number | null) => (v === null || Number.isNaN(v) ? "" : String(Math.round((v / factor) * 1000) / 1000).replace(".", ","));
  const [state, setState] = useState({ source: value, draft: display(value) });
  if (!Object.is(state.source, value)) setState({ source: value, draft: display(value) });

  return (
    <div
      className={`flex items-center h-11 w-full rounded-lg border bg-white transition-colors focus-within:border-primary-600 focus-within:ring-1 focus-within:ring-primary-600 ${
        invalid ? "border-rose-400" : "border-neutral-300"
      } ${disabled ? "opacity-60 bg-neutral-50" : ""}`}
    >
      <input
        id={id}
        aria-label={id ? undefined : label}
        aria-invalid={invalid || undefined}
        inputMode={factor === 1 ? "numeric" : "decimal"}
        disabled={disabled}
        placeholder={placeholder}
        value={state.draft}
        onChange={(e) => {
          const draft = e.target.value.replace(/[^\d.,]/g, "");
          const parsed = draft === "" ? (nullable ? null : NaN) : Math.round(Number(draft.replace(",", ".")) * factor * 1e6) / 1e6;
          const next = parsed !== null && factor === 100 ? Math.round(parsed) : parsed;
          setState({ source: next, draft });
          onChange(next);
        }}
        className="min-w-0 flex-1 h-full px-3.5 bg-transparent text-sm text-neutral-900 tabular-nums placeholder:text-neutral-400 focus:outline-none"
      />
      {unit && <span className="pe-3.5 text-sm text-neutral-500 whitespace-nowrap">{unit}</span>}
    </div>
  );
}
