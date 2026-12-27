"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Drawer } from "@/components/pro-dashboard/ui/drawer";
import { FormInput } from "@/components/pro-dashboard/ui/form-controls";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { LoadError } from "@/components/ui/load-error";
import { NumberField } from "@/components/ui/number-field";
import { Segmented } from "@/components/ui/segmented";
import type { StockOperationInput } from "@/lib/validations/checkout.schema";
import type { ProProduct } from "@/modules/pro/products.service";
import type { StockMovementView } from "@/modules/shop/stock.service";
import { proShopKeys } from "./shop-queries";

const OPERATIONS: { value: StockOperationInput["type"]; label: string; help: string }[] = [
  { value: "RECEIPT", label: "Livraison", help: "Ajoute les unités reçues." },
  { value: "COUNT", label: "Inventaire", help: "Remplace le stock par ce que vous avez compté, commandes mises de côté comprises." },
  { value: "CABIN_USE", label: "Utilisé au salon", help: "Retire les unités ouvertes pour vos prestations." },
  { value: "LOSS", label: "Perte", help: "Casse, vol ou produit périmé." },
  { value: "RETURN", label: "Retour client", help: "Remet en vente un produit rendu." },
];

const MOVEMENT_LABELS: Record<StockMovementView["type"], string> = {
  SALE: "Vente en caisse",
  RESERVATION: "Mis de côté pour une commande",
  RELEASE: "Remis en vente",
  PICKUP: "Commande remise",
  RECEIPT: "Livraison",
  CABIN_USE: "Utilisé au salon",
  LOSS: "Perte",
  RETURN: "Retour client",
  COUNT: "Inventaire",
};

const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Monter avec une `key` par produit. */
export function StockDrawer({ product, isOpen, onClose }: { product: ProProduct; isOpen: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<StockOperationInput["type"]>("RECEIPT");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const key = [...proShopKeys.products, product.id, "movements"];

  const { data: movements, isError, refetch, isFetching } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<{ movements: StockMovementView[] }>(`/pro/products/${product.id}/stock`)).data.movements,
    enabled: isOpen,
  });
  const apply = useMutation({
    mutationFn: async () => (await apiClient.post<{ movements: StockMovementView[] }>(`/pro/products/${product.id}/stock`, { type, quantity, note: note || undefined })).data.movements,
    onSuccess: (rows) => {
      queryClient.setQueryData(key, rows);
      queryClient.invalidateQueries({ queryKey: proShopKeys.products });
      setQuantity(null);
      setNote("");
      toast.success("Stock mis à jour.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  const canApply = quantity !== null && Number.isInteger(quantity) && (type === "COUNT" || quantity > 0) && !apply.isPending;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={product.name} subtitle="Stock et mouvements" width="md">
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-neutral-500">Disponible à la vente</dt>
            <dd className="text-2xl font-bold tabular-nums text-neutral-950">{product.stock}</dd>
          </div>
          <div>
            <dt className="text-sm text-neutral-500">Mis de côté</dt>
            <dd className="text-2xl font-bold tabular-nums text-neutral-950">{product.stockReserved}</dd>
          </div>
        </dl>

        <form
          className="space-y-3 pt-5 border-t border-neutral-200"
          onSubmit={(e) => {
            e.preventDefault();
            if (canApply) apply.mutate();
          }}
        >
          <Segmented label="Type de mouvement" options={OPERATIONS} value={type} onChange={setType} />
          <p className="text-sm text-neutral-500">{OPERATIONS.find((o) => o.value === type)?.help}</p>
          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <NumberField label="Quantité" nullable placeholder="Quantité" value={quantity} onChange={setQuantity} />
            <FormInput aria-label="Note" placeholder="Note (facultatif)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button type="submit" disabled={!canApply} className="btn btn-primary btn-sm">
            {apply.isPending ? "Enregistrement..." : "Enregistrer le mouvement"}
          </button>
        </form>

        <div className="pt-5 border-t border-neutral-200">
          <h4 className="text-base font-bold text-neutral-950 mb-2">Derniers mouvements</h4>
          {isError ? (
            <LoadError message="Impossible de charger les mouvements." onRetry={() => refetch()} isRetrying={isFetching} />
          ) : !movements ? (
            <InlineSkeleton width="w-full" height="h-10" />
          ) : movements.length === 0 ? (
            <p className="text-sm text-neutral-500">Aucun mouvement enregistré.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {movements.map((m) => (
                <li key={m.id} className="py-3 flex items-start justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-900">{MOVEMENT_LABELS[m.type]}</p>
                    <p className="text-neutral-500">
                      {dateTime.format(new Date(m.createdAt))}
                      {m.note && ` · ${m.note}`}
                    </p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-semibold text-neutral-900">{m.delta > 0 ? `+${m.delta}` : m.delta === 0 ? `${m.quantity} u.` : `−${-m.delta}`}</p>
                    <p className="text-neutral-500">reste {m.balance}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Drawer>
  );
}
