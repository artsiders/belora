"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Store } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { FormInput, FormTextarea, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { SaveBar } from "@/components/pro-dashboard/establishment/settings/save-bar";
import { SectionNav } from "@/components/pro-dashboard/establishment/settings/section-nav";
import { SettingsCard } from "@/components/pro-dashboard/establishment/settings/settings-card";
import { proShopKeys, useProShop } from "@/components/pro-dashboard/shop/shop-queries";
import { ShopSettingRow } from "@/components/shop/shop-setting-row";
import { SHOP_SECTIONS } from "@/components/shop/shop-settings-schema";
import { useSettingsForm } from "@/components/shop/use-settings-form";
import { Alert } from "@/components/ui/alert";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { LoadError } from "@/components/ui/load-error";
import { VENUE_ONLY_KEYS, venueShopFormSchema, type VenueShopSettings } from "@/modules/shop/settings";
import type { ProShopOverview, ShopClosedReason } from "@/modules/shop/shop.service";

const NAV = [{ id: "opening", label: "Ouverture" }, ...SHOP_SECTIONS.map((s) => ({ id: s.id, label: s.title }))];

const CLOSED: Record<Exclude<ShopClosedReason, "DISABLED">, string> = {
  PLATFORM: "Les boutiques sont momentanément suspendues sur Prestalinea. Vos réglages sont conservés.",
  BLOCKED: "Votre boutique a été suspendue par Prestalinea. Contactez-nous pour en connaître la raison.",
  PLAN: "Votre forfait ne comprend pas la boutique en ligne. Vous pouvez tout préparer, elle s'ouvrira au changement de forfait.",
  SUBSCRIPTION: "Votre abonnement n'est plus actif : la boutique est fermée en attendant.",
  ACTIVITY: "La boutique en ligne n'est pas proposée pour votre métier.",
  UNPUBLISHED: "Votre établissement n'est pas encore publié : la boutique ouvrira en même temps que lui.",
};

function ShopForm({ shop }: { shop: ProShopOverview }) {
  const queryClient = useQueryClient();
  const { form, set, isDirty, errors, errorCount, reset } = useSettingsForm<VenueShopSettings>(shop.settings, venueShopFormSchema);

  const save = useMutation({
    mutationFn: async () => (await apiClient.patch<{ shop: ProShopOverview }>("/pro/shop", form)).data.shop,
    onSuccess: (updated) => {
      queryClient.setQueryData(proShopKeys.shop, updated);
      toast.success("Boutique mise à jour.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  const { online, pendingReview, rejected } = shop.counts;

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (isDirty && errorCount === 0) save.mutate();
      }}
    >
      {shop.closedReason && shop.closedReason !== "DISABLED" && <Alert variant="warning" description={CLOSED[shop.closedReason]} />}

      <SettingsCard id="opening" icon={Store} title="Ouverture" description="Votre boutique a sa propre page, reliée à votre fiche publique.">
        <ToggleSwitch
          label={form.enabled ? "Boutique ouverte" : "Boutique fermée"}
          description={form.enabled ? "Les clients peuvent commander." : "Vos produits restent vendables en caisse. Les commandes déjà passées sont conservées."}
          checked={form.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <p className="text-sm text-neutral-600">
          {online === 0 ? "Aucun produit en ligne" : `${online} produit${online > 1 ? "s" : ""} en ligne`}
          {pendingReview > 0 && `, ${pendingReview} en cours de vérification`}
          {rejected > 0 && `, ${rejected} à corriger`}.{" "}
          <Link href="/pro/settings/products" className="text-primary-700 font-semibold underline underline-offset-2">
            Gérer mes produits
          </Link>
        </p>
        {shop.commissionRate > 0 && (
          <p className="text-sm text-neutral-600">
            Prestalinea retient jusqu&apos;à {(shop.commissionRate * 100).toLocaleString("fr-FR")} % sur les commandes en ligne remises au client. Rien sur vos ventes en caisse.
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 pt-1">
          <FormInput label="Titre" value={form.title} maxLength={60} placeholder="La boutique" error={errors.title} onChange={(e) => set("title", e.target.value)} />
          <FormTextarea
            label="Présentation"
            rows={2}
            maxLength={300}
            value={form.intro}
            placeholder="Ex : les soins que nous utilisons au salon, pour prolonger le résultat chez vous."
            helper={`${form.intro.length} / 300 caractères`}
            onChange={(e) => set("intro", e.target.value)}
          />
        </div>
      </SettingsCard>

      {SHOP_SECTIONS.map((section) => (
        <SettingsCard key={section.id} id={section.id} icon={section.icon} title={section.title} description={section.description}>
          <div className="divide-y divide-neutral-100">
            {section.fields
              .filter((f) => f.visible?.(form) ?? true)
              .map((field) => {
                const isOwn = VENUE_ONLY_KEYS.includes(field.key);
                return (
                  <ShopSettingRow
                    key={field.key}
                    field={field}
                    settings={form}
                    error={errors[field.key]}
                    locked={!isOwn && shop.lockedKeys.includes(field.key)}
                    onRestore={!isOwn && form[field.key] !== shop.defaults[field.key] ? () => set(field.key, shop.defaults[field.key]) : undefined}
                    onChange={(v) => set(field.key, v)}
                  />
                );
              })}
          </div>
        </SettingsCard>
      ))}

      <SaveBar isDirty={isDirty} isSaving={save.isPending} errorCount={errorCount} onReset={reset} onSave={() => save.mutate()} />
    </form>
  );
}

export default function ShopSettingsPage() {
  const { data: shop, isError, refetch, isFetching } = useProShop();
  return (
    <div className="p-4 sm:p-8 container mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 mb-6 border-b border-neutral-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Boutique en ligne</h1>
          <p className="text-sm sm:text-base text-neutral-500 mt-0.5">Vos clients réservent vos produits et les règlent au salon.</p>
        </div>
        {shop && shop.closedReason === null && (
          <Link href={`/venue/${shop.slug}/shop`} target="_blank" className="btn btn-outline btn-sm self-start sm:self-auto">
            <ExternalLink className="w-4 h-4" />
            Voir ma boutique
          </Link>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-8">
        <aside className="hidden lg:block">
          <SectionNav sections={NAV} />
        </aside>
        <div className="min-w-0 max-w-3xl">
          {isError ? (
            <LoadError message="Impossible de charger les réglages de la boutique." onRetry={() => refetch()} isRetrying={isFetching} />
          ) : shop ? (
            <ShopForm key={JSON.stringify(shop.settings)} shop={shop} />
          ) : (
            <div className="p-6 rounded-xl bg-white border border-neutral-200 space-y-4" aria-busy="true">
              <InlineSkeleton width="w-48" height="h-6" />
              <InlineSkeleton width="w-full" height="h-10" />
              <InlineSkeleton width="w-full" height="h-10" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
