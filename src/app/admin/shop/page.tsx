"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, PackageCheck, ShoppingBag, Store } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ADMIN_SHOP_KEY, PlatformShopForm } from "@/components/admin/shop/platform-shop-form";
import { ProductReview } from "@/components/admin/shop/product-review";
import { ShopVenues } from "@/components/admin/shop/shop-venues";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { LoadError } from "@/components/ui/load-error";
import { Segmented } from "@/components/ui/segmented";
import type { AdminShopOverview } from "@/modules/shop/admin-shop.service";
import { euros } from "@/modules/shop/format";

type Tab = "settings" | "products" | "venues";

export default function AdminShopPage() {
  const [tab, setTab] = useState<Tab>("settings");
  const { data, isError, isLoading, refetch, isFetching } = useQuery({
    queryKey: ADMIN_SHOP_KEY,
    queryFn: async () => (await apiClient.get<AdminShopOverview>("/admin/shop")).data,
    staleTime: 30_000,
  });
  const t = data?.totals;

  return (
    <div className="space-y-8 container mx-auto">
      <AdminPageHeader title="Boutique" description="Vente de produits par les salons, réservés en ligne et réglés sur place." />

      {isError ? (
        <LoadError message="Impossible de charger la boutique." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard label="Boutiques ouvertes" icon={Store} isLoading={isLoading} value={t?.openShops ?? "—"} hint={data ? `sur ${data.venues.length} établissements` : undefined} />
            <StatCard label="Commandes en cours" icon={ShoppingBag} isLoading={isLoading} value={t?.openOrders ?? "—"} />
            <StatCard label="Ventes remises" icon={PackageCheck} isLoading={isLoading} value={t ? euros(t.salesCents) : "—"} hint={t ? `${t.collectedOrders} commande${t.collectedOrders > 1 ? "s" : ""}` : undefined} />
            <StatCard label="Commission à facturer" icon={BadgePercent} isLoading={isLoading} value={t ? euros(t.commissionCents) : "—"} />
          </div>

          <Segmented<Tab>
            label="Sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: "settings", label: "Réglages" },
              { value: "products", label: t?.pendingProducts ? `Produits à vérifier (${t.pendingProducts})` : "Produits à vérifier" },
              { value: "venues", label: "Par établissement" },
            ]}
          />

          {/* Masqué plutôt que démonté : un brouillon de réglages survit au changement d'onglet */}
          {data && (
            <div hidden={tab !== "settings"}>
              <PlatformShopForm key={JSON.stringify(data.settings)} settings={data.settings} />
            </div>
          )}
          {tab === "products" && <ProductReview />}
          {tab === "venues" && data && <ShopVenues overview={data} />}
        </>
      )}
    </div>
  );
}
