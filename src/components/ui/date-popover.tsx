"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const localToday = () => {
  const n = new Date();
  return iso(n.getFullYear(), n.getMonth(), n.getDate());
};
const format = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(value));

interface DatePopoverProps {
  /** « 2026-12-31 », ou vide. */
  value: string;
  onChange: (value: string) => void;
  side?: "top" | "bottom";
}

/** Choix d'un jour à venir, dans une capsule de recherche. */
export function DatePopover({ value, onChange, side = "bottom" }: DatePopoverProps) {
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const isOpen = month !== null;

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setMonth(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMonth(null);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const toggle = () => {
    const [y, m] = (value || localToday()).split("-").map(Number);
    setMonth(isOpen ? null : { y, m: m - 1 });
  };
  const shift = (by: number) => {
    const d = new Date(month!.y, month!.m + by, 1);
    setMonth({ y: d.getFullYear(), m: d.getMonth() });
  };
  const today = isOpen ? localToday() : "";

  return (
    <div ref={ref} className="relative flex-1 min-w-0">
      <button type="button" onClick={toggle} aria-expanded={isOpen} className={`w-full flex items-center gap-3 px-3.5 py-2 text-start hover:bg-neutral-50 rounded-2xl cursor-pointer transition-colors ${value ? "pe-10" : ""}`}>
        <CalendarDays className="w-4 h-4 text-primary-600 shrink-0" aria-hidden />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-neutral-950 uppercase tracking-wide">Quand ?</span>
          <span className={`block text-sm sm:text-base font-medium truncate ${value ? "text-neutral-800" : "text-neutral-400"}`}>
            {value ? format(value, { day: "numeric", month: "short", year: "numeric" }) : "Ajouter une date"}
          </span>
        </span>
      </button>
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer la date" className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      )}
      {month && (
        <div className={`absolute z-50 inset-x-0 mx-auto sm:mx-0 sm:start-auto sm:end-0 w-72 bg-white rounded-2xl shadow-2xl border border-neutral-200 p-4 ${side === "top" ? "bottom-full mb-3" : "top-full mt-3"}`}>
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-sm font-bold text-neutral-950 capitalize" aria-live="polite">
              {format(iso(month.y, month.m, 1), { month: "long", year: "numeric" })}
            </span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Mois précédent" disabled={iso(month.y, month.m, 1) <= today} onClick={() => shift(-1)} className="p-1.5 hover:bg-neutral-100 rounded-lg text-neutral-700 cursor-pointer disabled:opacity-30 disabled:cursor-default">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" aria-label="Mois suivant" onClick={() => shift(1)} className="p-1.5 hover:bg-neutral-100 rounded-lg text-neutral-700 cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center mb-1 text-sm font-semibold text-neutral-400" aria-hidden>
            {["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-sm">
            {Array.from({ length: (new Date(month.y, month.m, 1).getDay() + 6) % 7 }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: new Date(month.y, month.m + 1, 0).getDate() }, (_, i) => {
              const day = iso(month.y, month.m, i + 1);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={day < today}
                  aria-pressed={day === value}
                  aria-label={format(day, { weekday: "long", day: "numeric", month: "long" })}
                  onClick={() => {
                    onChange(day);
                    setMonth(null);
                  }}
                  className={`h-8 w-8 mx-auto flex items-center justify-center rounded-xl font-medium transition-colors cursor-pointer disabled:text-neutral-300 disabled:cursor-default ${
                    day === value ? "bg-primary-600 text-white font-bold" : "text-neutral-800 enabled:hover:bg-neutral-100"
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
