"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RevenueChart } from "@/components/pro-dashboard/stats/revenue-chart";
import { LoadError } from "@/components/ui/load-error";
import { useAccess, useEstablishment } from "@/contexts/pro-establishment-context";
import { apiClient } from "@/lib/api-client";
import { capitalize, venueWords } from "@/modules/health/health";
import { euros } from "@/modules/shop/format";
import { monthLabel, shiftMonth } from "@/modules/stats/period";
import type { BestSeller, VenueStats } from "@/modules/stats/stats.service";

const percent = (ratio: number) => `${Math.round(ratio * 100)} %`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

export default function StatsPage() {
  const { currentEstablishment } = useEstablishment();
  // Un autre salon repart du mois en cours, sans garder les chiffres du précédent à l'écran
  return currentEstablishment ? <StatsContent key={currentEstablishment.id} venueId={currentEstablishment.id} isHealth={currentEstablishment.isHealth} /> : null;
}

function StatsContent({ venueId, isHealth }: { venueId: string; isHealth?: boolean }) {
  const { can } = useAccess();
  const words = venueWords(isHealth);
  const [month, setMonth] = useState<string | null>(null);
  const { data, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ["pro", "stats", venueId, month],
    queryFn: async () => (await apiClient.get<VenueStats>("/pro/stats", { params: month ? { month } : {} })).data,
    enabled: can("STATS"),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const shown = month ?? data?.month;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-4 sm:p-8 container mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Statistiques</h1>
          {data && shown && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Mois précédent"
                disabled={shown <= data.firstMonth}
                onClick={() => setMonth(shiftMonth(shown, -1))}
                className="btn btn-outline btn-sm"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden />
              </button>
              <p aria-live="polite" className="w-40 text-center text-base font-semibold text-neutral-950">{capitalize(monthLabel(shown))}</p>
              <button
                type="button"
                aria-label="Mois suivant"
                disabled={month === null || (data.isCurrentMonth && !isPlaceholderData)}
                onClick={() => setMonth(shiftMonth(shown, 1))}
                className="btn btn-outline btn-sm"
              >
                <ChevronRight className="w-4 h-4" aria-hidden />
              </button>
            </div>
          )}
        </div>

        {isError ? (
          <LoadError message="Impossible de charger les statistiques." onRetry={() => refetch()} isRetrying={isFetching} />
        ) : !data ? (
          <div className="space-y-6" aria-busy="true">
            {[1, 2].map((i) => (
              <div key={i} className="h-72 rounded-xl bg-white border border-neutral-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className={`space-y-6 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`} aria-busy={isPlaceholderData}>
            <Revenue stats={data} />
            <div className={`grid gap-6 ${isHealth ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
              <BestSellers title={isHealth ? "Principales consultations" : "Prestations les plus vendues"} items={data.bestServices} empty={`Aucune ${words.service} encaissée ce mois-ci.`} />
              {!isHealth && <BestSellers title="Produits les plus vendus" items={data.bestProducts} empty="Aucun produit encaissé ce mois-ci." />}
              <Clients stats={data} words={words} />
            </div>
            <Team stats={data} />
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="p-5 sm:p-6 rounded-xl bg-white border border-neutral-200 shadow-2xs">
      <h2 className="text-base font-bold text-neutral-950">{title}</h2>
      {note && <p className="mt-1 text-sm text-neutral-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Revenue({ stats: { month, isCurrentMonth, revenue } }: { stats: VenueStats }) {
  const previousName = monthLabel(shiftMonth(month, -1)).split(" ")[0];
  const previousPeriod = isCurrentMonth ? `du 1er au ${revenue.previousLastDay} ${previousName}` : `en ${previousName}`;
  const change = revenue.previousCents ? revenue.totalCents / revenue.previousCents - 1 : null;
  return (
    <Card title="Encaissé en caisse">
      <p className="text-4xl sm:text-5xl font-bold text-neutral-950">{euros(revenue.totalCents)}</p>
      <p className="mt-2 text-base text-neutral-600">
        {revenue.previousCents === null ? (
          `Aucun encaissement ${previousPeriod}.`
        ) : (
          <>
            {change !== null && (
              <strong className={change < 0 ? "text-rose-700" : "text-emerald-700"}>
                {change < 0 ? "−" : "+"}
                {percent(Math.abs(change))}
              </strong>
            )}{" "}
            par rapport à {euros(revenue.previousCents)} {previousPeriod}
          </>
        )}
      </p>
      <p className="mt-1 text-sm text-neutral-600">
        {plural(revenue.ticketCount, "ticket")}
        {revenue.depositsCents > 0 && `, plus ${euros(revenue.depositsCents)} d'acomptes déjà payés en ligne`}
      </p>
      {revenue.totalCents > 0 && (
        <div className="mt-6">
          <RevenueChart month={month} days={revenue.days} />
        </div>
      )}
    </Card>
  );
}

function BestSellers({ title, items, empty }: { title: string; items: BestSeller[]; empty: string }) {
  const max = Math.max(...items.map((i) => i.totalCents), 1);
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-600">{empty}</p>
      ) : (
        <ol className="space-y-4">
          {items.map((item) => (
            <li key={item.name}>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="min-w-0 text-neutral-800">
                  {item.name} <span className="text-neutral-500 whitespace-nowrap">× {item.quantity}</span>
                </span>
                <span className="font-semibold text-neutral-950 tabular-nums whitespace-nowrap">{euros(item.totalCents)}</span>
              </div>
              <Bar ratio={item.totalCents / max} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function Bar({ ratio }: { ratio: number }) {
  return (
    <div className="mt-1.5 h-2" aria-hidden>
      <div className="h-full min-w-0.5 rounded-e bg-primary-600" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}

function Clients({ stats: { clients }, words }: { stats: VenueStats; words: ReturnType<typeof venueWords> }) {
  const total = clients.newCount + clients.returningCount;
  const parts = [
    { label: clients.newCount > 1 ? "Nouveaux" : "Nouveau", count: clients.newCount, color: "bg-primary-600" },
    { label: clients.returningCount > 1 ? "Habituels" : "Habituel", count: clients.returningCount, color: "bg-neutral-400" },
  ];
  return (
    <Card title={`${capitalize(words.clients)} venus sur rendez-vous`}>
      {total === 0 ? (
        <p className="text-sm text-neutral-600">Aucun rendez-vous passé ce mois-ci.</p>
      ) : (
        <>
          <div className="flex h-2 gap-0.5" aria-hidden>
            {parts.filter((p) => p.count > 0).map((p) => (
              <span key={p.color} className={`rounded-full ${p.color}`} style={{ flexGrow: p.count }} />
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4">
            {parts.map((p) => (
              <div key={p.color}>
                <dt className="flex items-center gap-2 text-sm text-neutral-600">
                  <span className={`w-2.5 h-2.5 rounded-xs ${p.color}`} aria-hidden />
                  {p.label}
                </dt>
                <dd className="mt-1 text-2xl font-bold text-neutral-950">
                  {p.count} <span className="text-base font-normal text-neutral-600">soit {percent(p.count / total)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Card>
  );
}

function Team({ stats: { team } }: { stats: VenueStats }) {
  return (
    <Card title="Équipe" note="Remplissage : part des heures de travail prévues passée avec des clients. Les congés et les temps de pose ne comptent pas.">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 text-neutral-600">
              <th scope="col" className="pb-2 pe-2 sm:pe-4 text-start font-semibold">Nom</th>
              <th scope="col" className="pb-2 px-2 sm:px-4 text-start font-semibold">Remplissage</th>
              <th scope="col" className="pb-2 px-2 sm:px-4 text-end font-semibold"><abbr title="Rendez-vous" className="no-underline">RDV</abbr></th>
              <th scope="col" className="pb-2 ps-2 sm:ps-4 text-end font-semibold">Manqués</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {team.map((m) => (
              <tr key={m.id}>
                <th scope="row" className="py-3 pe-2 sm:pe-4 text-start font-semibold text-neutral-950">
                  {m.name}
                  {!m.isActive && <span className="block font-normal text-neutral-500">Ne fait plus partie de l&apos;équipe</span>}
                </th>
                <td className="py-3 px-2 sm:px-4">
                  {m.fillRate === null ? (
                    <span className="text-neutral-500">Aucun horaire</span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="hidden sm:block h-2 w-32 rounded-full bg-primary-100" aria-hidden>
                        <span className="block h-full rounded-full bg-primary-600" style={{ width: `${m.fillRate * 100}%` }} />
                      </span>
                      <span className="font-semibold text-neutral-950 tabular-nums">{percent(m.fillRate)}</span>
                    </div>
                  )}
                </td>
                <td className="py-3 px-2 sm:px-4 text-end tabular-nums">{m.appointments}</td>
                <td className="py-3 ps-2 sm:ps-4 text-end tabular-nums whitespace-nowrap">
                  {m.noShows}
                  {m.noShows > 0 && <span className="text-neutral-600"> ({percent(m.noShows / m.appointments)})</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
