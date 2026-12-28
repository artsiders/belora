"use client";

import { venueWords } from "@/modules/health/health";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { List, Map as MapIcon, ShoppingBag } from "lucide-react";
import { ActivityCircles } from "@/components/activities/activity-circles";
import { useActivities } from "@/components/activities/use-activities";
import { SearchBar } from "@/components/search/search-bar";
import { SearchMap } from "@/components/search/search-map";
import { SearchVenueRow } from "@/components/search/search-venue-row";
import { LoadError } from "@/components/ui/load-error";
import { apiClient } from "@/lib/api-client";
import { venueSearchSchema } from "@/lib/validations/venue-search.schema";
import { plural } from "@/modules/venues/format";
import type { VenueSearchPage } from "@/modules/venues/venue-search.service";

const CHIP = "h-10 px-4 rounded-lg border text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-2 shrink-0";
const chipState = (active: boolean) => (active ? "bg-neutral-950 border-neutral-950 text-white" : "bg-white border-neutral-200 text-neutral-700 hover:border-neutral-400");

export function SearchClient({ withProducts }: { withProducts: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const query = venueSearchSchema.omit({ page: true }).parse({ ...Object.fromEntries(params), location: params.get("location") || params.get("city") || undefined });
  const filterKey = JSON.stringify(query);

  const { data, isError, isFetching, isPlaceholderData, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["venues", query],
    queryFn: async ({ pageParam }) => (await apiClient.get<VenueSearchPage>("/venues", { params: { ...query, page: pageParam } })).data,
    initialPageParam: 1,
    getNextPageParam: ({ pagination: p }) => (p.page < p.totalPages ? p.page + 1 : undefined),
    staleTime: 60_000,
    gcTime: 600_000,
    placeholderData: keepPreviousData,
  });
  const { data: activities = [] } = useActivities();

  const venues = useMemo(() => data?.pages.flatMap((p) => p.venues) ?? [], [data]);
  const total = data?.pages[0].pagination.total ?? 0;

  // Précision par famille de prestations : elle repart de zéro à chaque nouvelle recherche
  const [family, setFamily] = useState({ key: filterKey, name: "" });
  const activeFamily = family.key === filterKey ? family.name : "";
  const families = query.category ? [...new Set(venues.flatMap((v) => v.categories))].sort((a, b) => a.localeCompare(b, "fr")) : [];
  const shown = useMemo(() => (activeFamily ? venues.filter((v) => v.categories.includes(activeFamily)) : venues), [venues, activeFamily]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");

  const hrefWith = (changes: Partial<Record<keyof typeof query, string | undefined>>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...query, ...changes })) if (value) next.set(key, value);
    return next.size ? `/search?${next}` : "/search";
  };
  const go = (changes: Parameters<typeof hrefWith>[0]) => router.push(hrefWith(changes), { scroll: false });

  const activity = activities.find((a) => a.slug === query.category);
  const activityName = activity?.name;
  const words = venueWords(activity?.isHealth);
  const hasFilters = Object.values(query).some(Boolean);

  return (
    <div>
      <div className="border-b border-neutral-200">
        <div className="container-belora pt-4">
          <ActivityCircles
            keepScroll
            withProducts={withProducts}
            activeSlug={query.category ?? "all"}
            items={[{ slug: "all", name: "Tout", href: hrefWith({ category: undefined }), icon: "all" }, ...activities.map((a) => ({ slug: a.slug, name: a.name, icon: a.icon, href: hrefWith({ category: a.slug }) }))]}
          />
        </div>
        <div className="container-belora py-4 space-y-3">
          <SearchBar
            key={filterKey}
            collapsible
            initial={{ q: query.q, place: query.location, date: query.date }}
            activeFilters={[...(query.shop ? ["Vend des produits"] : []), ...(activeFamily ? [activeFamily] : [])]}
            keep={{ category: query.category, shop: query.shop }}
          >
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              <button type="button" aria-pressed={Boolean(query.shop)} onClick={() => go({ shop: query.shop ? undefined : "1" })} className={`${CHIP} ${chipState(Boolean(query.shop))}`}>
                <ShoppingBag className="w-4 h-4" aria-hidden />
                Vend des produits
              </button>
              {families.length > 1 &&
                families.map((name) => (
                  <button key={name} type="button" aria-pressed={activeFamily === name} onClick={() => setFamily({ key: filterKey, name: activeFamily === name ? "" : name })} className={`${CHIP} ${chipState(activeFamily === name)}`}>
                    {name}
                  </button>
                ))}
            </div>
          </SearchBar>
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-2">
        <div className={`px-5 sm:px-8 lg:ps-10 py-5 pb-24 lg:pb-10 ${mobileView === "map" ? "hidden lg:block" : ""}`}>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h1 className="text-xl font-bold text-neutral-950">
              {activityName ?? "Tous les salons"}
              {query.location && `, ${query.location}`}
            </h1>
            <p className="text-sm text-neutral-600 shrink-0" aria-live="polite">
              {data && plural(activeFamily ? shown.length : total, words.venue)}
            </p>
          </div>

          {isError ? (
            <LoadError message="Impossible de charger les salons." onRetry={() => refetch()} isRetrying={isFetching} />
          ) : !data ? (
            <ul className="space-y-6 pt-3" aria-busy="true" aria-label="Chargement des salons">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="flex gap-4">
                  <div className="w-28 h-28 sm:w-36 rounded-lg bg-neutral-100 animate-pulse" />
                  <div className="flex-1 space-y-2.5 pt-1">
                    <div className="h-4 w-1/2 rounded bg-neutral-100 animate-pulse" />
                    <div className="h-4 w-1/3 rounded bg-neutral-100 animate-pulse" />
                  </div>
                </li>
              ))}
            </ul>
          ) : shown.length === 0 ? (
            <div className="py-14 text-center space-y-4">
              <p className="text-base text-neutral-700">{query.date ? `Aucun ${words.venue} n'a de créneau libre ce jour-là avec ces filtres.` : `Aucun ${words.venue} ne correspond à cette recherche.`}</p>
              {hasFilters && (
                <button type="button" onClick={() => router.push("/search")} className="btn btn-outline">
                  Effacer les filtres
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className={`space-y-1 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}>
                {shown.map((v) => (
                  <SearchVenueRow key={v.id} venue={v} isSelected={selectedId === v.id} onHover={setHoveredId} />
                ))}
              </ul>
              {hasNextPage && (
                <button type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="btn btn-outline btn-block mt-6">
                  {isFetchingNextPage ? "Chargement..." : `Afficher plus de ${words.venues}`}
                </button>
              )}
            </>
          )}
        </div>

        <div className={`h-[calc(100dvh-4.0625rem)] lg:sticky lg:top-16.25 border-s border-neutral-200 ${mobileView === "list" ? "hidden lg:block" : ""}`}>
          <SearchMap
            key={mobileView}
            venues={shown}
            selectedVenueId={selectedId}
            hoveredVenueId={hoveredId}
            onSelectVenue={(id) => {
              setSelectedId(id);
              if (id) document.getElementById(`venue-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
          />
        </div>
      </div>

      <button type="button" onClick={() => setMobileView((v) => (v === "list" ? "map" : "list"))} className="lg:hidden fixed bottom-5 inset-x-0 mx-auto w-fit z-30 btn btn-dark shadow-lg">
        {mobileView === "list" ? <MapIcon className="w-4 h-4" aria-hidden /> : <List className="w-4 h-4" aria-hidden />}
        {mobileView === "list" ? "Voir la carte" : "Voir la liste"}
      </button>
    </div>
  );
}
