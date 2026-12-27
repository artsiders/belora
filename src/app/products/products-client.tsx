"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { marketplaceQuerySchema } from "@/lib/validations/marketplace.schema";
import { ProductTile } from "@/components/marketplace/product-tile";
import { SearchBar } from "@/components/search/search-bar";
import { LoadError } from "@/components/ui/load-error";
import { Select } from "@/components/ui/select";
import type { MarketplacePage } from "@/modules/shop/marketplace.service";

const PRICES = [
  { value: "all", label: "Tous les prix" },
  { value: "0-15", label: "Moins de 15 €" },
  { value: "15-25", label: "De 15 à 25 €" },
  { value: "25-", label: "Plus de 25 €" },
];
const SORTS = [
  { value: "selection", label: "Notre sélection" },
  { value: "price-asc", label: "Prix croissant" },
  { value: "price-desc", label: "Prix décroissant" },
  { value: "new", label: "Nouveautés" },
];
const GRID = "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-8";

export function ProductsClient() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = marketplaceQuerySchema.parse(Object.fromEntries(params));

  const { data, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ["marketplace-products", query],
    queryFn: async () => (await apiClient.get<MarketplacePage>("/shop/products", { params: query })).data,
    staleTime: 60_000,
    gcTime: 600_000,
    placeholderData: keepPreviousData,
  });

  /** Les filtres vivent dans l'adresse : la page se partage et le retour arrière fonctionne. */
  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ page: undefined, ...changes })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(next.size ? `${pathname}?${next}` : pathname, { scroll: "page" in changes });
  };

  const price = query.min === undefined && query.max === undefined ? "all" : `${query.min ?? 0}-${query.max ?? ""}`;
  const hasFilters = Boolean(query.q || query.category || query.city || price !== "all");
  const cities = data?.cities ?? [];
  // Une ville saisie depuis l'accueil peut différer de la liste (casse, partie du nom)
  const city = cities.find((c) => c.toLowerCase() === query.city?.toLowerCase()) ?? query.city;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SearchBar
          collapsible
          key={`${query.q}|${query.city}`}
          mode="product"
          initial={{ q: query.q, place: city }}
          keep={{ category: query.category, min: query.min, max: query.max, sort: query.sort === "selection" ? undefined : query.sort }}
          cities={cities}
        />
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-neutral-200">
        <div role="group" aria-label="Rayons" className="flex min-w-0 gap-2 overflow-x-auto no-scrollbar">
          {[undefined, ...(data?.categories ?? [])].map((c) => {
            const active = c?.toLowerCase() === query.category?.toLowerCase();
            return (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => update({ category: c })}
                className={`h-10 px-4 rounded-lg border text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? "bg-neutral-950 border-neutral-950 text-white" : "bg-white border-neutral-200 text-neutral-700 hover:border-neutral-400"
                }`}
              >
                {c ?? "Tout"}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:w-90 lg:shrink-0">
          <Select
            size="lg"
            aria-label="Prix"
            value={price}
            onChange={(v) => {
              const [min, max] = v === "all" ? [] : v.split("-");
              update({ min: min && min !== "0" ? min : undefined, max: max || undefined });
            }}
            options={PRICES.some((p) => p.value === price) ? PRICES : [...PRICES, { value: price, label: query.max === undefined ? `Dès ${query.min} €` : `De ${query.min ?? 0} à ${query.max} €` }]}
          />
          <Select size="lg" aria-label="Trier par" value={query.sort} onChange={(v) => update({ sort: v === "selection" ? undefined : v })} options={SORTS} />
        </div>
      </div>

      {isError ? (
        <LoadError message="Impossible de charger les produits." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : !data ? (
        <ul className={GRID} aria-busy="true" aria-label="Chargement des produits">
          {Array.from({ length: 10 }, (_, i) => (
            <li key={i} className="space-y-2.5">
              <div className="aspect-square rounded-lg bg-neutral-100 animate-pulse" />
              <div className="h-4 w-3/4 rounded bg-neutral-100 animate-pulse" />
            </li>
          ))}
        </ul>
      ) : data.total === 0 ? (
        <div className="py-16 text-center space-y-4">
          <p className="text-base text-neutral-700">{hasFilters ? "Aucun produit ne correspond à ces filtres." : "Aucun salon ne vend de produits pour le moment."}</p>
          {hasFilters && (
            <button type="button" onClick={() => router.push(pathname)} className="btn btn-outline">
              Effacer les filtres
            </button>
          )}
        </div>
      ) : (
        <div className={`space-y-8 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}>
          <div className="flex items-center justify-between gap-4 text-sm">
            <p className="text-neutral-600" aria-live="polite">
              {data.total} produit{data.total > 1 ? "s" : ""}
            </p>
            {hasFilters && (
              <button type="button" onClick={() => router.push(pathname)} className="font-semibold text-primary-700 hover:underline underline-offset-4 cursor-pointer">
                Effacer les filtres
              </button>
            )}
          </div>
          <ul className={GRID}>
            {data.products.map((p) => (
              <ProductTile key={p.id} product={p} />
            ))}
          </ul>
          {data.pageCount > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-center gap-4 text-sm">
              <button type="button" disabled={data.page <= 1} onClick={() => update({ page: String(data.page - 1) })} className="btn btn-outline btn-sm">
                Précédent
              </button>
              <span className="text-neutral-600 tabular-nums">
                Page {data.page} sur {data.pageCount}
              </span>
              <button type="button" disabled={data.page >= data.pageCount} onClick={() => update({ page: String(data.page + 1) })} className="btn btn-outline btn-sm">
                Suivant
              </button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
