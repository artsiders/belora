"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { ProductImage } from "@/components/shop/product-image";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { LoadError } from "@/components/ui/load-error";
import { euros, formatDay, formatDayTime } from "@/modules/shop/format";
import type { CustomerOrder } from "@/modules/shop/orders.service";

function headline(o: CustomerOrder): { title: string; text: string } {
  const tz = o.venue.timezone;
  const when = o.booking ? `pendant votre rendez-vous, ${formatDayTime(o.booking.startTime, tz)}` : `à partir du ${formatDay(o.pickupFrom, tz)}`;
  switch (o.status) {
    case "PENDING":
      return { title: "Demande envoyée", text: `${o.venue.name} doit encore la confirmer. Retrait prévu ${when}.` };
    case "CONFIRMED":
      return { title: "Commande confirmée", text: `Vos produits sont mis de côté. Retrait ${when}.` };
    case "READY":
      return { title: "Votre commande est prête", text: `Elle vous attend au salon jusqu'au ${formatDay(o.expiresAt, tz)}.` };
    case "COLLECTED":
      return { title: "Commande remise", text: `Retirée le ${formatDay(o.collectedAt!, tz)}.` };
    case "CANCELLED":
      return { title: "Commande annulée", text: "Rien ne vous a été débité." };
    case "EXPIRED":
      return { title: "Commande non retirée", text: "Le délai est passé et les produits ont été remis en vente. Rien ne vous a été débité." };
  }
}

export function OrderClient({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [isConfirming, setIsConfirming] = useState(false);
  const key = ["shop", "order", token];
  const { data: order, isError, error, refetch, isFetching } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<{ order: CustomerOrder }>(`/shop/orders/${token}`)).data.order,
    staleTime: 15_000,
    retry: (count, err) => (err as unknown as ApiErrorResponse).statusCode !== 404 && count < 2,
  });
  const cancel = useMutation({
    mutationFn: async () => apiClient.post(`/shop/orders/${token}/cancel`, {}),
    onSuccess: () => {
      setIsConfirming(false);
      toast.success("Commande annulée.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["account", "orders"] });
    },
  });

  if (isError) {
    return (
      <div className="max-w-2xl mx-auto">
        {(error as unknown as ApiErrorResponse).statusCode === 404 ? (
          <div className="py-10 text-center space-y-3">
            <h1 className="text-2xl font-bold text-neutral-950">Commande introuvable</h1>
            <p className="text-base text-neutral-600">Vérifiez que vous avez ouvert le lien complet reçu par e-mail.</p>
          </div>
        ) : (
          <LoadError message="Impossible de charger votre commande." onRetry={() => refetch()} isRetrying={isFetching} />
        )}
      </div>
    );
  }
  if (!order) {
    return (
      <div className="max-w-2xl mx-auto space-y-4" aria-busy="true">
        <div className="h-9 w-72 rounded-lg bg-neutral-100 animate-pulse" />
        <div className="h-48 rounded-xl bg-neutral-100 animate-pulse" />
      </div>
    );
  }

  const { title, text } = headline(order);
  const isOpen = ["PENDING", "CONFIRMED", "READY"].includes(order.status);
  const steps = ["Confirmée", "Prête", "Remise"];
  const reached = { PENDING: 0, CONFIRMED: 1, READY: 2, COLLECTED: 3, CANCELLED: -1, EXPIRED: -1 }[order.status];

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <header>
        <h1 className="font-display text-3xl sm:text-4xl text-neutral-950">{title}</h1>
        <p className="mt-3 text-base text-neutral-700">{text}</p>
        {order.closeReason && <p className="mt-1 text-base text-neutral-700">Motif : {order.closeReason}</p>}
        <p className="mt-1 text-sm text-neutral-500">
          Référence {order.reference}
        </p>
      </header>

      {reached >= 0 && (
        <ol className="grid grid-cols-3 gap-2">
          {steps.map((step, i) => (
            <li key={step} aria-current={reached === i + 1 ? "step" : undefined} className={`pt-2 border-t-4 text-sm ${i < reached ? "border-primary-600 text-neutral-950 font-semibold" : "border-neutral-200 text-neutral-500"}`}>
              {step}
            </li>
          ))}
        </ol>
      )}

      <section className="rounded-xl border border-neutral-200 divide-y divide-neutral-200">
        <ul className="divide-y divide-neutral-100 px-5">
          {order.lines.map((l) => (
            <li key={l.id} className="py-4 flex items-center gap-4 text-sm">
              <ProductImage id={l.image} alt="" sizes="56px" className="w-14 h-14 rounded-lg shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-neutral-950">{l.name}</p>
                <p className="text-neutral-500">
                  {l.quantity} × {euros(l.unitPriceCents)}
                  {order.status === "COLLECTED" && l.collectedQuantity < l.quantity && `, ${l.collectedQuantity} remis`}
                </p>
              </div>
              <p className="font-semibold tabular-nums text-neutral-950">{euros(l.unitPriceCents * l.quantity)}</p>
            </li>
          ))}
        </ul>
        <div className="p-5 flex items-baseline justify-between">
          <span className="text-sm text-neutral-600">
            {isOpen ? "À régler au salon" : "Total de la commande"}
            {order.discountPercent > 0 && `, remise de ${order.discountPercent} % déduite`}
          </span>
          <span className="text-xl font-bold tabular-nums text-neutral-950">{euros(order.totalCents)}</span>
        </div>
      </section>

      <section className="text-sm text-neutral-700 space-y-1">
        <h2 className="text-base font-bold text-neutral-950">{order.venue.name}</h2>
        <p>
          {order.venue.address}, {order.venue.city}
        </p>
        {order.venue.phone && (
          <p>
            <a href={`tel:${order.venue.phone.replace(/\s/g, "")}`} className="underline underline-offset-2">
              {order.venue.phone}
            </a>
          </p>
        )}
        {isOpen && order.pickupInstructions && <p className="pt-2 whitespace-pre-line">{order.pickupInstructions}</p>}
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href={`/venue/${order.venue.slug}/shop`} className="btn btn-outline">
          Revenir à la boutique
        </Link>
        {order.canCancel && (
          <button type="button" onClick={() => setIsConfirming(true)} className="btn btn-ghost">
            Annuler ma commande
          </button>
        )}
      </div>

      <ConfirmModal
        isOpen={isConfirming}
        title="Annuler votre commande ?"
        description="Les produits seront remis en vente et le salon prévenu."
        confirmLabel="Annuler ma commande"
        tone="danger"
        isPending={cancel.isPending}
        onConfirm={() => cancel.mutate()}
        onClose={() => setIsConfirming(false)}
      />
    </div>
  );
}
