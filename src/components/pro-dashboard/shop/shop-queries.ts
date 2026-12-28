"use client";

import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/contexts/pro-establishment-context";
import { apiClient } from "@/lib/api-client";
import type { ProShopOverview } from "@/modules/shop/shop.service";
import type { OrderFilter, VenueOrders } from "@/modules/shop/orders.service";

export const proShopKeys = {
  shop: ["pro", "shop"] as const,
  orders: ["pro", "orders"] as const,
  products: ["pro", "products"] as const,
};

export function useProShop() {
  return useQuery({
    queryKey: proShopKeys.shop,
    queryFn: async () => (await apiClient.get<{ shop: ProShopOverview }>("/pro/shop")).data.shop,
    staleTime: 30_000,
  });
}

export function useVenueOrders(filter: OrderFilter, search = "") {
  const { can } = useAccess();
  return useQuery({
    queryKey: [...proShopKeys.orders, filter, search],
    queryFn: async () => (await apiClient.get<VenueOrders>("/pro/orders", { params: { filter, ...(search ? { q: search } : {}) } })).data,
    enabled: can(["SHOP", "CHECKOUT"]),
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}
