"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Pencil, Plus, Search, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { ProductDrawer } from "@/components/pro-dashboard/shop/product-drawer";
import { proShopKeys, useProShop } from "@/components/pro-dashboard/shop/shop-queries";
import { StockDrawer } from "@/components/pro-dashboard/shop/stock-drawer";
import { ProductImage } from "@/components/shop/product-image";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/segmented";
import { euros } from "@/modules/shop/format";
import type { ProProduct } from "@/modules/pro/products.service";

const FILTERS = [
  { value: "all", label: "En vente" },
  { value: "online", label: "En ligne" },
  { value: "low", label: "Stock faible" },
  { value: "archived", label: "Archivés" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const MATCH: Record<Filter, (p: ProProduct) => boolean> = {
  all: (p) => p.isActive,
  online: (p) => p.isActive && p.isOnline,
  low: (p) => p.isActive && p.isLowStock,
  archived: (p) => !p.isActive,
};

function OnlineState({ product: p }: { product: ProProduct }) {
  if (!p.isOnline || !p.isActive) return <span className="text-neutral-400">Non</span>;
  if (p.moderationStatus === "PENDING") return <span className="text-amber-800">En vérification</span>;
  if (p.moderationStatus === "REJECTED") return <span className="text-rose-700 font-semibold">À corriger</span>;
  return <span className="text-emerald-800">Oui{p.isFeatured && ", en avant"}</span>;
}

export default function ProductsSettingsPage() {
  const queryClient = useQueryClient();
  const { data: shop } = useProShop();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  // Le tiroir reste monté pendant sa fermeture ; la clé change à chaque ouverture
  const [editor, setEditor] = useState<{ product: ProProduct | null; isOpen: boolean; key: number }>({ product: null, isOpen: false, key: 0 });
  const [stockOf, setStockOf] = useState<{ id: string; isOpen: boolean } | null>(null);
  const [toDelete, setToDelete] = useState<ProProduct | null>(null);

  const { data: products, isError, refetch, isFetching } = useQuery({
    queryKey: proShopKeys.products,
    queryFn: async () => (await apiClient.get<{ products: ProProduct[] }>("/pro/products")).data.products,
    staleTime: 30_000,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await apiClient.delete<{ result: "deleted" | "archived" }>(`/pro/products/${id}`)).data.result,
    onSuccess: (result) => {
      toast.success(result === "archived" ? "Produit archivé : il a déjà été vendu ou commandé." : "Produit supprimé.");
      setToDelete(null);
      queryClient.invalidateQueries({ queryKey: proShopKeys.products });
      queryClient.invalidateQueries({ queryKey: proShopKeys.shop });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const open = (product: ProProduct | null) => setEditor((prev) => ({ product, isOpen: true, key: prev.key + 1 }));
  const q = search.trim().toLowerCase();
  const rows = products?.filter(MATCH[filter]).filter((p) => !q || [p.name, p.brand, p.category, p.ean].some((t) => t?.toLowerCase().includes(q)));
  const stockProduct = products?.find((p) => p.id === stockOf?.id);

  return (
    <div className="p-4 sm:p-8 container mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Produits</h1>
          <p className="text-sm sm:text-base text-neutral-500 mt-0.5">
            Un seul catalogue et un seul stock pour la caisse et la{" "}
            <Link href="/pro/settings/shop" className="text-primary-700 font-semibold underline underline-offset-2">
              boutique en ligne
            </Link>
            .
          </p>
        </div>
        <button type="button" onClick={() => open(null)} className="btn btn-primary btn-sm self-start sm:self-auto">
          <Plus className="w-4 h-4" />
          Ajouter un produit
        </button>
      </div>

      {isError ? (
        <LoadError message="Impossible de charger vos produits." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : products?.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Aucun produit pour l'instant"
          description="Ajoutez les produits que vous vendez au salon : ils seront disponibles en caisse, puis en ligne si vous le souhaitez."
          action={{ label: "Ajouter un produit", onClick: () => open(null) }}
        />
      ) : (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <Segmented
              label="Filtrer les produits"
              options={FILTERS.map((f) => ({ value: f.value, label: products ? `${f.label} (${products.filter(MATCH[f.value]).length})` : f.label }))}
              value={filter}
              onChange={setFilter}
            />
            <div className="relative w-full lg:w-64">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" aria-hidden />
              <input type="search" aria-label="Rechercher un produit" placeholder="Nom, marque, code-barres" value={search} onChange={(e) => setSearch(e.target.value)} className="input input-sm w-full ps-9" />
            </div>
          </div>

          <div className="relative rounded-xl bg-white border border-neutral-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="p-3.5 font-semibold">Produit</th>
                  <th className="p-3.5 font-semibold text-right">Prix TTC</th>
                  <th className="p-3.5 font-semibold text-right">Stock</th>
                  <th className="p-3.5 font-semibold">En ligne</th>
                  <th className="p-3.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {!rows ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={5} className="p-3.5">
                        <div className="h-10 rounded-lg bg-neutral-100 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-neutral-500">
                      Aucun produit ne correspond.
                    </td>
                  </tr>
                ) : (
                  rows.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3.5">
                        <div className="flex items-center gap-3 min-w-40">
                          <ProductImage id={p.images[0]} alt="" sizes="44px" className="w-11 h-11 rounded-lg shrink-0" />
                          <div>
                            <p className="font-semibold text-neutral-950">{p.name}</p>
                            <p className="text-neutral-500">{[p.brand, p.size, p.category].filter(Boolean).join(" · ")}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 text-right tabular-nums font-semibold whitespace-nowrap">{euros(p.priceCents)}</td>
                      <td className="p-3.5 text-right tabular-nums whitespace-nowrap">
                        {p.stock === null ? (
                          <span className="text-neutral-400">Non suivi</span>
                        ) : (
                          <>
                            <span className={p.isLowStock ? "text-amber-800 font-semibold" : "text-neutral-900"}>{p.stock}</span>
                            {p.stockReserved > 0 && <span className="block text-neutral-500">{p.stockReserved} de côté</span>}
                          </>
                        )}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <OnlineState product={p} />
                      </td>
                      <td className="p-3.5">
                        <div className="flex justify-end gap-1">
                          {p.stock !== null && (
                            <button type="button" onClick={() => setStockOf({ id: p.id, isOpen: true })} className="btn btn-outline btn-xs">
                              <Boxes className="hidden xl:block w-3.5 h-3.5" />
                              Stock
                            </button>
                          )}
                          <button type="button" onClick={() => open(p)} className="btn btn-outline btn-xs">
                            <Pencil className="hidden xl:block w-3.5 h-3.5" />
                            Modifier
                          </button>
                          {p.isActive && (
                            <button type="button" onClick={() => setToDelete(p)} className="btn btn-ghost btn-xs" aria-label={`Supprimer ${p.name}`}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <ProductDrawer key={editor.key} product={editor.product} isOpen={editor.isOpen} rules={shop?.rules} onClose={() => setEditor((prev) => ({ ...prev, isOpen: false }))} />
      {stockProduct && stockOf && (
        <StockDrawer key={stockProduct.id} product={stockProduct} isOpen={stockOf.isOpen} onClose={() => setStockOf((prev) => prev && { ...prev, isOpen: false })} />
      )}
      <ConfirmModal
        isOpen={toDelete !== null}
        title="Supprimer ce produit ?"
        description={
          <>
            <strong>{toDelete?.name}</strong> disparaîtra de la caisse et de la boutique. S&apos;il a déjà été vendu ou commandé, il sera archivé pour garder l&apos;historique.
          </>
        }
        confirmLabel="Supprimer"
        tone="danger"
        isPending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
