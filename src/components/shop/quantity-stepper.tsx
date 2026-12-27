"use client";

import { Minus, Plus } from "lucide-react";

interface QuantityStepperProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}

export function QuantityStepper({ label, value, min = 0, max, onChange }: QuantityStepperProps) {
  const button =
    "w-10 h-10 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:text-neutral-300 disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer transition-colors";
  return (
    <div role="group" aria-label={`Quantité : ${label}`} className="inline-flex items-center rounded-lg border border-neutral-300 bg-white overflow-hidden">
      <button type="button" className={button} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label="Diminuer">
        <Minus className="w-4 h-4" />
      </button>
      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="Augmenter">
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}
