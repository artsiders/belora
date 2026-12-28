"use client";

import { useState } from "react";
import { euros } from "@/modules/shop/format";
import { daysInMonth, monthDays, niceCeiling } from "@/modules/stats/period";

const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00Z`));
const axisEuros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: cents % 100 === 0 ? 0 : 2 });

/** Ventes jour par jour. Les jours à venir gardent leur place, vide. */
export function RevenueChart({ month, days }: { month: string; days: { date: string; cents: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceCeiling(Math.max(...days.map((d) => d.cents)));
  const total = daysInMonth(month);
  const hovered = active === null ? undefined : days[active];

  return (
    <div>
      <div className="flex gap-3" aria-hidden>
        <div className="flex h-48 flex-col justify-between text-sm leading-none text-neutral-500 tabular-nums text-end">
          <span>{axisEuros(top)}</span>
          <span>{axisEuros(top / 2)}</span>
          <span>{axisEuros(0)}</span>
        </div>
        <div className="relative flex-1 min-w-0" onPointerLeave={() => setActive(null)}>
          <div className="relative h-48 py-1.5">
            <div className="absolute inset-x-0 inset-y-1.5 flex flex-col justify-between">
              <span className="h-px bg-neutral-200" />
              <span className="h-px bg-neutral-200" />
              <span className="h-px bg-neutral-300" />
            </div>
            <div className="relative flex h-full">
              {monthDays(month).map((date, i) => {
                const cents = days[i]?.cents ?? 0;
                return (
                  <div
                    key={date}
                    className="flex h-full flex-1 items-end justify-center px-px"
                    onPointerEnter={() => setActive(i < days.length ? i : null)}
                    onPointerDown={() => setActive(i < days.length ? i : null)}
                  >
                    {cents > 0 && (
                      <span
                        className={`w-full max-w-6 min-h-0.5 rounded-t ${active === i ? "bg-primary-800" : "bg-primary-600"}`}
                        style={{ height: `${(cents / top) * 100}%` }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {hovered && active !== null && (
              <div
                className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm shadow-md"
                style={active < total / 2 ? { left: `${((active + 1) / total) * 100}%` } : { right: `${((total - active) / total) * 100}%` }}
              >
                <p className="font-bold text-neutral-950">{euros(hovered.cents)}</p>
                <p className="text-neutral-600">{dayLabel(hovered.date)}</p>
              </div>
            )}
          </div>
          <div className="relative h-5 text-sm text-neutral-500 tabular-nums">
            {[1, 5, 10, 15, 20, 25, total].map((day) => (
              <span key={day} className="absolute -translate-x-1/2" style={{ left: `${((day - 0.5) / total) * 100}%` }}>
                {day}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold text-neutral-700 hover:text-neutral-950">Voir le détail par jour</summary>
        <table className="mt-3 w-full max-w-md">
          <caption className="sr-only">Montant encaissé par jour</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Encaissé</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {days.filter((d) => d.cents > 0).map((d) => (
              <tr key={d.date}>
                <th scope="row" className="py-2 text-start font-normal text-neutral-600 first-letter:uppercase">{dayLabel(d.date)}</th>
                <td className="py-2 text-end font-semibold text-neutral-950 tabular-nums">{euros(d.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
