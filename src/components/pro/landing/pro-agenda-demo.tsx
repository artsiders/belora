"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";
import { formatPrice } from "@/modules/billing/format";
import type { ProDemo } from "@/modules/pro/pro-landing.service";

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** Journée d'exemple, avec l'équipe et les tarifs publics d'un salon. */
export function ProAgendaDemo({ demo }: { demo: ProDemo }) {
  const [selected, setSelected] = useState("all");
  const shown = demo.staff.filter((m) => selected === "all" || m.id === selected);
  const total = shown.flatMap((m) => m.appointments).reduce((sum, a) => sum + a.priceCents, 0);
  const tabs = [{ id: "all", label: "Toute l’équipe" }, ...demo.staff.map((m) => ({ id: m.id, label: m.name.split(/\s+/)[0] }))];

  return (
    <div className="rounded-xl border border-neutral-200/90 bg-white shadow-md overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-neutral-200/80 flex flex-wrap items-center justify-between gap-4">
        <p className="flex items-center gap-2 font-bold text-neutral-950 text-sm sm:text-base">
          <CalendarDays className="w-5 h-5 text-primary-600" aria-hidden />
          Exemple de journée
        </p>
        {demo.staff.length > 1 && (
          <div role="group" aria-label="Filtrer par collaborateur" className="flex max-w-full items-center gap-1.5 p-1 rounded-lg bg-neutral-100 border border-neutral-200/80 text-sm font-medium overflow-x-auto no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected === t.id}
                onClick={() => setSelected(t.id)}
                className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${selected === t.id ? "bg-white text-neutral-950 shadow-2xs font-semibold" : "text-neutral-600 hover:text-neutral-900"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`grid grid-cols-1 divide-y md:divide-y-0 md:divide-x divide-neutral-200/80 p-4 sm:p-6 gap-6 md:gap-0 ${shown.length >= 3 ? "md:grid-cols-3" : shown.length === 2 ? "md:grid-cols-2" : ""}`}>
        {shown.map((m) => (
          <div key={m.id} className="md:px-4 pb-6 last:pb-0 md:pb-0 space-y-3.5">
            <div className="flex items-center gap-3 pb-3 border-b border-neutral-100">
              <div className="relative w-10 h-10 shrink-0 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 flex items-center justify-center text-sm font-semibold text-neutral-600">
                {m.avatar ? <Image src={m.avatar} alt="" fill sizes="40px" className="object-cover" /> : initials(m.name)}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-neutral-950 truncate">{m.name}</h3>
                <p className="text-sm text-primary-700 font-semibold truncate">{m.role}</p>
              </div>
            </div>
            {m.appointments.map((a, i) => (
              <div key={a.id} className={`p-4 border border-neutral-200/80 border-s-3 space-y-1.5 ${i === 0 ? "border-s-primary-600 bg-primary-50/40" : "border-s-neutral-400 bg-neutral-50"}`}>
                <div className="flex justify-between items-start gap-3 text-sm font-semibold">
                  <span className="text-neutral-950">{a.service}</span>
                  <span className="num shrink-0 text-neutral-700 bg-white px-2 py-0.5 rounded-sm border border-neutral-200">
                    {a.start} - {a.end}
                  </span>
                </div>
                <p className="text-sm text-neutral-600">{a.category}</p>
                <p className="flex items-center gap-1.5 text-sm text-neutral-700 font-medium pt-1">
                  <Clock className="w-3.5 h-3.5 text-neutral-400" aria-hidden />
                  {a.durationMinutes} min, {formatPrice(a.priceCents)}
                </p>
              </div>
            ))}
            {m.appointments.length === 0 && <p className="text-sm text-neutral-500">Aucun rendez-vous dans cet exemple.</p>}
          </div>
        ))}
      </div>

      <div className="p-4 sm:p-5 bg-neutral-50 border-t border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm sm:text-base text-neutral-700">
        <p>
          Total des prestations affichées : <strong className="text-neutral-950 num">{formatPrice(total)}</strong>
        </p>
        <p className="text-sm text-neutral-600">
          Équipe et tarifs de{" "}
          <Link href={`/venue/${demo.venue.slug}`} className="font-semibold text-primary-700 hover:underline underline-offset-4">
            {demo.venue.name}
          </Link>
          , à {demo.venue.city}. Horaires fictifs.
        </p>
      </div>
    </div>
  );
}
