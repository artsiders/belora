"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { LoadError } from "@/components/ui/load-error";
import { VenueTile } from "@/components/venues/venue-tile";
import { apiClient } from "@/lib/api-client";
import type { VenueSearchPage } from "@/modules/venues/venue-search.service";

/** Quelques salons de la plateforme, depuis l'espace client. */
export function AccountVenues() {
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["venues", "account"],
    queryFn: async () => (await apiClient.get<VenueSearchPage>("/venues")).data,
    staleTime: 60_000,
  });

  if (isError) return <LoadError message="Impossible de charger les salons." onRetry={() => refetch()} isRetrying={isFetching} />;
  if (data?.venues.length === 0) return <p className="py-10 text-center text-base text-neutral-600">Aucun salon en ligne pour le moment.</p>;
  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-7" aria-busy={!data}>
        {data ? data.venues.slice(0, 6).map((v) => <VenueTile key={v.id} venue={v} />) : [0, 1, 2].map((i) => <li key={i} className="aspect-3/2 rounded-lg bg-neutral-100 animate-pulse" />)}
      </ul>
      <Link href="/search" className="btn btn-outline">
        Voir tous les salons
      </Link>
    </div>
  );
}
