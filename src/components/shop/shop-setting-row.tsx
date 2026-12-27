"use client";

import { Lock, LockOpen, RotateCcw } from "lucide-react";
import { FormInput, FormTextarea, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { NumberField } from "@/components/ui/number-field";
import { Segmented } from "@/components/ui/segmented";
import type { VenueShopSettings } from "@/modules/shop/settings";
import type { ShopField } from "./shop-settings-schema";

interface ShopSettingRowProps {
  field: ShopField;
  settings: VenueShopSettings;
  onChange: (value: never) => void;
  error?: string;
  /** Salon : réglage imposé par la plateforme. */
  locked?: boolean;
  /** Salon : la valeur diffère de celle proposée. */
  onRestore?: () => void;
  /** Administration : bascule « imposé aux salons ». */
  lock?: { active: boolean; onToggle: () => void };
}

function rangeError(field: ShopField, value: unknown): string | undefined {
  if (field.kind !== "number" && field.kind !== "money") return undefined;
  if (!Number.isFinite(value)) return "Indiquez un nombre.";
  if (field.kind === "number" && !Number.isInteger(value)) return "Indiquez un nombre entier.";
  const n = value as number;
  if (n >= field.min && n <= field.max) return undefined;
  const scale = field.kind === "money" ? 100 : 1;
  return `Entre ${field.min / scale} et ${(field.max / scale).toLocaleString("fr-FR")}.`;
}

export function ShopSettingRow({ field, settings, onChange, error, locked = false, onRestore, lock }: ShopSettingRowProps) {
  const value = settings[field.key];
  const emit = onChange as (value: unknown) => void;
  const help = typeof field.help === "function" ? field.help(settings) : field.help;
  const message = rangeError(field, value) ?? error;
  const isWide = field.kind === "text";

  return (
    <div className={`py-4 first:pt-0 last:pb-0 flex gap-x-8 gap-y-3 ${isWide ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:justify-between"}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-neutral-900">{field.label}</span>
          {lock && (
            <button
              type="button"
              aria-pressed={lock.active}
              onClick={lock.onToggle}
              className={`inline-flex items-center gap-1 text-sm cursor-pointer underline-offset-2 hover:underline ${
                lock.active ? "text-primary-700 font-semibold" : "text-neutral-500"
              }`}
            >
              {lock.active ? <Lock className="w-3.5 h-3.5" aria-hidden /> : <LockOpen className="w-3.5 h-3.5" aria-hidden />}
              {lock.active ? "Imposé aux salons" : "Modifiable par le salon"}
            </button>
          )}
        </div>
        {help && <p className="text-sm text-neutral-500 mt-0.5">{help}</p>}
        {locked && (
          <p className="text-sm text-neutral-500 mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden />
            Fixé par Prestalinea
          </p>
        )}
        {onRestore && !locked && (
          <button type="button" onClick={onRestore} className="mt-1 inline-flex items-center gap-1 text-sm text-primary-700 hover:underline underline-offset-2 cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden />
            Revenir à la valeur proposée
          </button>
        )}
        {message && !isWide && <p className="text-sm text-rose-600 mt-1">{message}</p>}
      </div>

      <div className={isWide ? "w-full" : "shrink-0"}>
        {field.kind === "toggle" && (
          <div role="group" aria-label={field.label}>
            <ToggleSwitch checked={Boolean(value)} onChange={emit} disabled={locked} />
          </div>
        )}
        {(field.kind === "number" || field.kind === "money") && (
          <div className="w-full sm:w-40">
            <NumberField
              label={field.label}
              value={value as number}
              onChange={emit}
              factor={field.kind === "money" ? 100 : 1}
              unit={field.kind === "money" ? "€" : field.unit}
              disabled={locked}
              invalid={Boolean(message)}
            />
          </div>
        )}
        {field.kind === "choice" && <Segmented label={field.label} options={field.options} value={String(value)} onChange={emit} disabled={locked} />}
        {field.kind === "text" &&
          (field.multiline ? (
            <FormTextarea aria-label={field.label} rows={2} value={String(value)} maxLength={field.maxLength} placeholder={field.placeholder} disabled={locked} error={message} onChange={(e) => emit(e.target.value)} />
          ) : (
            <FormInput aria-label={field.label} type={field.type ?? "text"} value={String(value)} maxLength={field.maxLength} placeholder={field.placeholder} disabled={locked} error={message} onChange={(e) => emit(e.target.value)} />
          ))}
      </div>
    </div>
  );
}
