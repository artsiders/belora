"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { LoadError } from "@/components/ui/load-error";
import { ORDER_STATUS, euros, formatDay, formatDayTime } from "@/modules/shop/format";
import type { CustomerOrder } from "@/modules/shop/orders.service";

const useAccountOrders = () =>
  useQuery({
    queryKey: ["account", "orders"],
    queryFn: async () => (await apiClient.get<{ orders: CustomerOrder[] }>("/account/orders")).data.orders,
    staleTime: 30_000,
  });

export function AccountOrders() {
  const { data: orders, isError, refetch, isFetching } = useAccountOrders();
  if (isError) return <LoadError message="Impossible de charger vos commandes." onRetry={() => refetch()} isRetrying={isFetching} />;
  if (!orders) return <div className="h-24 rounded-2xl bg-neutral-100 animate-pulse" aria-busy="true" />;
  if (orders.length === 0) {
    return (
      <div className="py-12 text-center space-y-2">
        <h2 className="text-lg font-bold text-neutral-950">Aucune commande</h2>
        <p className="text-sm text-neutral-600">Les produits réservés dans les boutiques des salons apparaîtront ici.</p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200">
      {orders.map((o) => {
        const isOpen = ["PENDING", "CONFIRMED", "READY"].includes(o.status);
        const tz = o.venue.timezone;
        return (
          <li key={o.id}>
            <Link href={`/order/${o.token}`} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50 transition-colors">
              <div>
                <p className="text-base font-semibold text-neutral-950">{o.venue.name}</p>
                <p className="text-sm text-neutral-700">{o.lines.map((l) => (l.quantity > 1 ? `${l.quantity} × ${l.name}` : l.name)).join(", ")}</p>
                <p className="text-sm text-neutral-500">
                  {!isOpen ? `Commandée le ${formatDay(o.createdAt, tz)}` : o.booking ? `À retirer à votre rendez-vous, ${formatDayTime(o.booking.startTime, tz)}` : `À retirer du ${formatDay(o.pickupFrom, tz)} au ${formatDay(o.expiresAt, tz)}`}
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <p className="text-base font-bold tabular-nums text-neutral-950">{euros(o.totalCents)}</p>
                <p className={`text-sm font-semibold ${ORDER_STATUS[o.status].className}`}>{ORDER_STATUS[o.status].label}</p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
