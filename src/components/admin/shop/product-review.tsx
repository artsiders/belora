"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageSearch } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { FormTextarea } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { ProductImage } from "@/components/shop/product-image";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/segmented";
import type { ReviewProduct } from "@/modules/shop/admin-shop.service";
import { euros } from "@/modules/shop/format";
import { ADMIN_SHOP_KEY } from "./platform-shop-form";

const STATUSES = [
  { value: "PENDING", label: "À vérifier" },
  { value: "APPROVED", label: "En ligne" },
  { value: "REJECTED", label: "Refusés" },
] as const;
type Status = (typeof STATUSES)[number]["value"];

export function ProductReview() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("PENDING");
  const [toReject, setToReject] = useState<ReviewProduct | null>(null);
  const [note, setNote] = useState("");
  const { data: products, isError, refetch, isFetching } = useQuery({
    queryKey: [...ADMIN_SHOP_KEY, "products", status],
    queryFn: async () => (await apiClient.get<{ products: ReviewProduct[] }>("/admin/shop/products", { params: { status } })).data.products,
    staleTime: 15_000,
  });
  const decide = useMutation({
    mutationFn: async (v: { id: string; status: "APPROVED" | "REJECTED"; note?: string }) => apiClient.patch(`/admin/shop/products/${v.id}`, { status: v.status, note: v.note ?? "" }),
    onSuccess: (_r, v) => {
      toast.success(v.status === "APPROVED" ? "Produit publié." : "Produit retiré de la vente en ligne. Le salon voit votre message.");
      setToReject(null);
      queryClient.invalidateQueries({ queryKey: ADMIN_SHOP_KEY });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  return (
    <div className="space-y-5">
      <Segmented label="État des produits" options={STATUSES} value={status} onChange={setStatus} />
      {isError ? (
        <LoadError message="Impossible de charger les produits." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : !products ? (
        <div className="h-40 rounded-xl bg-white border border-neutral-200 animate-pulse" aria-busy="true" />
      ) : products.length === 0 ? (
        <EmptyState icon={PackageSearch} title={status === "PENDING" ? "Aucun produit à vérifier" : status === "APPROVED" ? "Aucun produit en ligne" : "Aucun produit refusé"} />
      ) : (
        <ul className="space-y-4">
          {products.map((p) => (
            <li key={p.id} className="p-5 rounded-xl bg-white border border-neutral-200 flex flex-col sm:flex-row gap-5">
              <div className="flex sm:flex-col gap-2 shrink-0">
                {(p.images.length ? p.images.slice(0, 3) : [null]).map((id, i) => (
                  <ProductImage key={id ?? i} id={id} alt={id ? `${p.name}, photo ${i + 1}` : ""} sizes="96px" className={`rounded-lg ${i === 0 ? "w-24 h-24" : "w-24 h-24 sm:h-14"}`} />
                ))}
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                <div>
                  <p className="text-base font-bold text-neutral-950">{p.name}</p>
                  <p className="text-neutral-500">
                    {[p.brand, p.size, p.category, euros(p.priceCents)].filter(Boolean).join(" · ")}
                    {" · "}
                    <Link href={`/venue/${p.venue.slug}`} target="_blank" className="underline underline-offset-2">
                      {p.venue.name}
                    </Link>
                  </p>
                </div>
                <p className="text-neutral-700 whitespace-pre-line">{p.description || "Aucune description."}</p>
                {p.usageTips && <p className="text-neutral-600">Conseils : {p.usageTips}</p>}
                {p.ingredients && <p className="text-neutral-600">Composition : {p.ingredients}</p>}
                {p.moderationNote && <p className="text-rose-700">Motif du refus : {p.moderationNote}</p>}
                <div className="flex gap-2 pt-2">
                  {status !== "APPROVED" && (
                    <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: p.id, status: "APPROVED" })} className="btn btn-dark btn-sm">
                      Publier
                    </button>
                  )}
                  {status !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={decide.isPending}
                      onClick={() => {
                        setNote("");
                        setToReject(p);
                      }}
                      className="btn btn-outline btn-sm"
                    >
                      Refuser
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={toReject !== null}
        onClose={() => setToReject(null)}
        title={`Refuser « ${toReject?.name ?? ""} »`}
        description="Le produit quitte la boutique, mais reste vendable en caisse."
        maxWidth="md"
        footer={
          <>
            <button type="button" onClick={() => setToReject(null)} className="btn btn-ghost">
              Annuler
            </button>
            <button type="button" disabled={note.trim().length < 5 || decide.isPending} onClick={() => toReject && decide.mutate({ id: toReject.id, status: "REJECTED", note: note.trim() })} className="btn btn-dark">
              Refuser le produit
            </button>
          </>
        }
      >
        <FormTextarea label="Ce que le salon doit corriger" required rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </div>
  );
}
