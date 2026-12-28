"use client";

import { Suspense, useDeferredValue, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackageCheck, Phone, Search } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { useAccess } from "@/contexts/pro-establishment-context";
import { FormTextarea } from "@/components/pro-dashboard/ui/form-controls";
import { proShopKeys, useProShop, useVenueOrders } from "@/components/pro-dashboard/shop/shop-queries";
import { ProductImage } from "@/components/shop/product-image";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/segmented";
import type { OrderAction } from "@/lib/validations/shop.schema";
import { ORDER_STATUS, euros, formatDay, formatDayTime } from "@/modules/shop/format";
import type { OrderFilter, ProOrder } from "@/modules/shop/orders.service";

type Tab = Exclude<OrderFilter, "open">;
const TABS: { value: Tab; label: string }[] = [
  { value: "todo", label: "À préparer" },
  { value: "ready", label: "À retirer" },
  { value: "collected", label: "Remises" },
  { value: "closed", label: "Annulées" },
];
const EMPTY: Record<Tab, { title: string; description: string }> = {
  todo: { title: "Rien à préparer", description: "Les nouvelles commandes arrivent ici." },
  ready: { title: "Aucune commande en attente de retrait", description: "Les commandes marquées prêtes attendent ici leur client." },
  collected: { title: "Aucune commande remise", description: "Les commandes encaissées sont conservées ici." },
  closed: { title: "Aucune commande annulée", description: "Vous y verrez aussi les commandes non retirées à temps." },
};

function pickupText(o: ProOrder) {
  if (o.status === "COLLECTED") return `Remise le ${formatDay(o.collectedAt!)}${o.ticketNumber ? `, ticket ${o.ticketNumber}` : ""}`;
  if (o.status === "CANCELLED" || o.status === "EXPIRED") return `${o.status === "EXPIRED" ? "Expirée" : "Annulée"} le ${formatDay(o.closedAt!)}`;
  if (o.booking) return `Pendant son rendez-vous, ${formatDayTime(o.booking.startTime)}`;
  return `Passe au salon à partir du ${formatDay(o.pickupFrom)}`;
}

function OrderCard({ order: o, onAction, onCancel, isPending }: { order: ProOrder; onAction: (a: OrderAction) => void; onCancel: () => void; isPending: boolean }) {
  const { can } = useAccess();
  const isOpen = ["PENDING", "CONFIRMED", "READY"].includes(o.status);
  return (
    <li className="p-5 rounded-xl bg-white border border-neutral-200 shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <p className="text-base font-bold text-neutral-950">{o.clientName}</p>
          <p className="text-sm text-neutral-700 mt-0.5">{pickupText(o)}</p>
          <p className="text-sm text-neutral-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{o.reference}</span>
            <a href={`tel:${o.clientPhone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:text-neutral-900">
              <Phone className="w-3.5 h-3.5" aria-hidden />
              {o.clientPhone}
            </a>
            {isOpen && <span>Gardée jusqu&apos;au {formatDay(o.expiresAt)}</span>}
          </p>
        </div>
        <div className="sm:text-right shrink-0">
          <p className="text-lg font-bold tabular-nums text-neutral-950">{euros(o.totalCents)}</p>
          <p className={`text-sm font-semibold ${ORDER_STATUS[o.status].className}`}>{ORDER_STATUS[o.status].label}</p>
        </div>
      </div>

      <ul className="mt-4 pt-4 border-t border-neutral-100 grid grid-cols-1 md:grid-cols-2 gap-3">
        {o.lines.map((l) => (
          <li key={l.id} className="flex items-center gap-3 text-sm">
            <ProductImage id={l.image} alt="" sizes="40px" className="w-10 h-10 rounded-lg shrink-0" />
            <span className="tabular-nums font-bold text-neutral-950 whitespace-nowrap">{l.quantity} ×</span>
            <span className="min-w-0 text-neutral-800">
              {l.name}
              {o.status === "COLLECTED" && l.collectedQuantity < l.quantity && <span className="text-neutral-500"> ({l.collectedQuantity} remis)</span>}
            </span>
          </li>
        ))}
      </ul>
      {o.note && <p className="mt-3 text-sm text-neutral-700">Message du client : « {o.note} »</p>}
      {o.closeReason && <p className="mt-3 text-sm text-neutral-600">Motif : {o.closeReason}</p>}

      {isOpen && (
        <div className="mt-4 pt-4 border-t border-neutral-100 flex flex-wrap items-center gap-2">
          {o.status === "PENDING" && (
            <button type="button" disabled={isPending} onClick={() => onAction({ action: "accept" })} className="btn btn-primary btn-sm">
              Accepter
            </button>
          )}
          {o.status === "CONFIRMED" && (
            <button type="button" disabled={isPending} onClick={() => onAction({ action: "ready" })} className="btn btn-primary btn-sm">
              Marquer prête
            </button>
          )}
          {o.status !== "PENDING" && can("CHECKOUT") && (
            <Link
              href={`/pro/checkout?orderId=${o.id}${o.booking ? `&appointmentId=${o.booking.id}` : ""}`}
              className={`btn btn-sm ${o.status === "READY" ? "btn-primary" : "btn-outline"}`}
            >
              Remettre et encaisser
            </Link>
          )}
          <span className="flex-1" />
          <button type="button" disabled={isPending} onClick={() => onAction({ action: "extend" })} className="btn btn-ghost btn-sm">
            Garder plus longtemps
          </button>
          <button type="button" disabled={isPending} onClick={onCancel} className="btn btn-ghost btn-sm">
            {o.status === "PENDING" ? "Refuser" : "Annuler"}
          </button>
        </div>
      )}
    </li>
  );
}

const DONE: Record<OrderAction["action"], string> = {
  accept: "Commande acceptée.",
  ready: "Commande prête.",
  extend: "Durée de garde prolongée.",
  cancel: "Commande annulée. Les produits sont remis en vente.",
};

function OrdersContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  // `?tab=` ouvre un onglet précis (depuis une notification)
  const tabParam = TABS.find((t) => t.value === searchParams.get("tab"))?.value;
  const [appliedTabParam, setAppliedTabParam] = useState(tabParam);
  const [tab, setTab] = useState<Tab>(tabParam ?? "todo");
  if (tabParam !== appliedTabParam) {
    setAppliedTabParam(tabParam);
    if (tabParam) setTab(tabParam);
  }
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [toCancel, setToCancel] = useState<ProOrder | null>(null);
  const [reason, setReason] = useState("");
  const { data: shop } = useProShop();
  const { data, isError, refetch, isFetching } = useVenueOrders(tab, deferredSearch);

  const action = useMutation({
    mutationFn: async ({ id, ...body }: OrderAction & { id: string }) => apiClient.patch(`/pro/orders/${id}`, body),
    onSuccess: (_res, { action: name }) => {
      toast.success(DONE[name]);
      if (name === "cancel") setToCancel(null);
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: proShopKeys.orders });
      queryClient.invalidateQueries({ queryKey: proShopKeys.products });
    },
  });
  const isShopOff = shop && !shop.settings.enabled;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-4 sm:p-8 container mx-auto space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Commandes</h1>
          <p className="text-sm sm:text-base text-neutral-500 mt-0.5">Les produits réservés en ligne, à remettre et à encaisser au salon.</p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <Segmented label="Filtrer les commandes" value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t.value, label: data ? `${t.label} (${data.counts[t.value]})` : t.label }))} />
          <div className="relative w-full lg:w-72">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" aria-hidden />
            <input type="search" aria-label="Rechercher une commande" placeholder="Client, téléphone, référence" value={search} onChange={(e) => setSearch(e.target.value)} className="input input-sm w-full ps-9" />
          </div>
        </div>

        {isError ? (
          <LoadError message="Impossible de charger les commandes." onRetry={() => refetch()} isRetrying={isFetching} />
        ) : !data ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 rounded-xl bg-white border border-neutral-200 animate-pulse" />
            ))}
          </div>
        ) : data.orders.length === 0 ? (
          deferredSearch ? (
            <EmptyState icon={Search} title="Aucune commande ne correspond" description="Vérifiez l'orthographe ou cherchez dans un autre onglet." />
          ) : tab === "todo" && isShopOff ? (
            <div className="p-10 rounded-2xl bg-white border border-neutral-200/80 text-center space-y-3">
              <h2 className="text-base font-semibold text-neutral-900">Votre boutique en ligne est fermée</h2>
              <p className="text-sm text-neutral-500">Ouvrez-la pour recevoir des commandes.</p>
              <Link href="/pro/settings/shop" className="btn btn-primary btn-sm">
                Configurer ma boutique
              </Link>
            </div>
          ) : (
            <EmptyState icon={PackageCheck} {...EMPTY[tab]} />
          )
        ) : (
          <ul className="space-y-4">
            {data.orders.map((o) => (
              <OrderCard
                key={o.id}
                order={o}
                isPending={action.isPending && action.variables?.id === o.id}
                onAction={(a) => action.mutate({ id: o.id, ...a })}
                onCancel={() => {
                  setReason("");
                  setToCancel(o);
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        isOpen={toCancel !== null}
        title={`Annuler la commande de ${toCancel?.clientName ?? ""} ?`}
        description={
          <span className="block space-y-4">
            <span className="block">Les produits seront remis en vente{toCancel?.clientEmail ? " et le client prévenu par e-mail" : ". Le client n'a pas laissé d'e-mail : pensez à l'appeler"}.</span>
            <FormTextarea label="Motif (facultatif)" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} helper={toCancel?.clientEmail ? "Repris dans l'e-mail au client." : undefined} />
          </span>
        }
        confirmLabel="Annuler la commande"
        tone="danger"
        isPending={action.isPending}
        onConfirm={() => toCancel && action.mutate({ id: toCancel.id, action: "cancel", reason: reason.trim() || undefined })}
        onClose={() => setToCancel(null)}
      />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense>
      <OrdersContent />
    </Suspense>
  );
}
