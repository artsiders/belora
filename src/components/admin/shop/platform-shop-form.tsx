"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgePercent, ShieldCheck, Store } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { FormRadio, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { SaveBar } from "@/components/pro-dashboard/establishment/settings/save-bar";
import { SectionNav } from "@/components/pro-dashboard/establishment/settings/section-nav";
import { SettingsCard } from "@/components/pro-dashboard/establishment/settings/settings-card";
import { ShopSettingRow } from "@/components/shop/shop-setting-row";
import { SHOP_SECTIONS } from "@/components/shop/shop-settings-schema";
import { useSettingsForm } from "@/components/shop/use-settings-form";
import { NumberField } from "@/components/ui/number-field";
import { TagInput } from "@/components/ui/tag-input";
import type { AdminShopOverview } from "@/modules/shop/admin-shop.service";
import { euros } from "@/modules/shop/format";
import { shopCommission } from "@/modules/shop/rules";
import { VENUE_ONLY_KEYS, platformShopFormSchema, type PlatformShopSettings, type VenueShopSettings } from "@/modules/shop/settings";

export const ADMIN_SHOP_KEY = ["admin", "shop"] as const;

const SECTIONS = SHOP_SECTIONS.map((s) => ({ ...s, fields: s.fields.filter((f) => !VENUE_ONLY_KEYS.includes(f.key)) }));
const NAV = [
  { id: "platform", label: "Ouverture et catalogue" },
  { id: "control", label: "Contrôle des produits" },
  { id: "commission", label: "Commission" },
  ...SECTIONS.map((s) => ({ id: s.id, label: s.title })),
];

const MODES: { value: PlatformShopSettings["commissionMode"]; label: string; description: string }[] = [
  { value: "DISABLED", label: "Aucune commission", description: "La boutique est comprise dans l'abonnement." },
  { value: "NEW_CLIENTS", label: "Nouveaux clients", description: "Première commande d'un client apporté par Prestalinea." },
  { value: "MARKETPLACE", label: "Commandes venues de Prestalinea", description: "Habitués compris. Le lien direct du salon reste sans commission." },
  { value: "ALL", label: "Toutes les commandes en ligne", description: "Lien direct compris. Les ventes en caisse ne sont jamais concernées." },
];

const EXAMPLE_CENTS = 4500;

function Row({ label, help, error, children }: { label: string; help?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-x-8 gap-y-3 py-4 first:pt-0 last:pb-0">
      <div>
        <p className="text-sm font-semibold text-neutral-900">{label}</p>
        {help && <p className="text-sm text-neutral-500 mt-0.5">{help}</p>}
        {error && <p className="text-sm text-rose-600 mt-1">{error}</p>}
      </div>
      <div className="w-full sm:w-40 shrink-0">{children}</div>
    </div>
  );
}

/** Remonter avec une `key` pour repartir des valeurs enregistrées. */
export function PlatformShopForm({ settings }: { settings: PlatformShopSettings }) {
  const queryClient = useQueryClient();
  const { form, set, isDirty, errors, errorCount, reset } = useSettingsForm<PlatformShopSettings>(settings, platformShopFormSchema);
  const setDefault = (key: keyof VenueShopSettings, value: unknown) => set("venueDefaults", { ...form.venueDefaults, [key]: value });
  const toggleLock = (key: keyof VenueShopSettings) =>
    set("lockedKeys", form.lockedKeys.includes(key) ? form.lockedKeys.filter((k) => k !== key) : [...form.lockedKeys, key]);

  const save = useMutation({
    mutationFn: async () => (await apiClient.patch<AdminShopOverview>("/admin/shop", form)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(ADMIN_SHOP_KEY, data);
      toast.success("Réglages enregistrés.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const example = shopCommission(form.commissionRate, EXAMPLE_CENTS, form);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[200px_minmax(0,1fr)] gap-8">
      <aside className="hidden xl:block">
        <SectionNav sections={NAV} />
      </aside>
      <form
        noValidate
        className="space-y-6 min-w-0 max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (isDirty && errorCount === 0) save.mutate();
        }}
      >
        <SettingsCard id="platform" icon={Store} title="Ouverture et catalogue" description="Ce qui s'applique à toute la plateforme.">
          <ToggleSwitch
            label={form.enabled ? "Boutiques ouvertes" : "Boutiques suspendues"}
            description={form.enabled ? "Chaque salon choisit d'ouvrir la sienne." : "Aucune boutique n'est visible. Les commandes en cours peuvent encore être remises."}
            checked={form.enabled}
            onChange={(v) => set("enabled", v)}
          />
          <TagInput label="Rayons proposés" helper="Les salons peuvent aussi créer les leurs. Entrée pour ajouter." value={form.categories} max={60} maxLength={40} onChange={(v) => set("categories", v)} />
          <div className="divide-y divide-neutral-100">
            <Row label="Photos par produit" error={errors.maxImagesPerProduct && "Entre 1 et 10."}>
              <NumberField label="Photos par produit" unit="max." value={form.maxImagesPerProduct} invalid={Boolean(errors.maxImagesPerProduct)} onChange={(v) => set("maxImagesPerProduct", v ?? NaN)} />
            </Row>
            <Row label="Produits en ligne par salon" help="Vide : sans limite." error={errors.maxProductsPerVenue && "Au moins 1, ou vide."}>
              <NumberField label="Produits en ligne par salon" nullable placeholder="Illimité" value={form.maxProductsPerVenue} invalid={Boolean(errors.maxProductsPerVenue)} onChange={(v) => set("maxProductsPerVenue", v)} />
            </Row>
          </div>
        </SettingsCard>

        <SettingsCard id="control" icon={ShieldCheck} title="Contrôle des produits" description="Vérifié à chaque mise en ligne. La caisse n'est pas concernée.">
          <div className="space-y-5">
            <ToggleSwitch
              label="Valider chaque fiche avant publication"
              description={form.moderation === "ALL" ? "Une fiche nouvelle ou modifiée attend votre accord dans « Produits à vérifier »." : "Les fiches sont publiées tout de suite. Vous pouvez en refuser une à tout moment."}
              checked={form.moderation === "ALL"}
              onChange={(v) => set("moderation", v ? "ALL" : "NONE")}
            />
            <ToggleSwitch label="Photo obligatoire" checked={form.requirePhoto} onChange={(v) => set("requirePhoto", v)} />
            <ToggleSwitch label="Description obligatoire" checked={form.requireDescription} onChange={(v) => set("requireDescription", v)} />
            <TagInput
              label="Termes interdits"
              helper="Un produit qui contient l'un de ces mots ne peut pas être mis en ligne. Accents et pluriels simples sont reconnus."
              value={form.blockedTerms}
              max={200}
              maxLength={60}
              onChange={(v) => set("blockedTerms", v)}
            />
          </div>
        </SettingsCard>

        <SettingsCard id="commission" icon={BadgePercent} title="Commission" description="Indépendante de celle des rendez-vous. Le taux est figé quand le client commande et dû seulement si la commande est remise.">
          <div className="space-y-3">
            {MODES.map((m) => (
              <FormRadio key={m.value} name="shopCommissionMode" label={m.label} description={m.description} checked={form.commissionMode === m.value} onChange={() => set("commissionMode", m.value)} />
            ))}
          </div>
          {form.commissionMode !== "DISABLED" && (
            <>
              <div className="divide-y divide-neutral-100 pt-4 border-t border-neutral-100">
                <Row label="Taux" help="Un taux négocié avec un salon reste prioritaire." error={errors.commissionRate && "Entre 0 et 50 %."}>
                  <NumberField label="Taux" factor={0.01} unit="%" value={form.commissionRate} invalid={Boolean(errors.commissionRate)} onChange={(v) => set("commissionRate", v ?? NaN)} />
                </Row>
                <Row label="Minimum par commande" error={errors.commissionMinCents && "Indiquez un montant."}>
                  <NumberField label="Minimum par commande" factor={100} unit="€" value={form.commissionMinCents} invalid={Boolean(errors.commissionMinCents)} onChange={(v) => set("commissionMinCents", v ?? NaN)} />
                </Row>
                <Row label="Plafond par commande" help="Vide : sans plafond." error={errors.commissionMaxCents && "Au moins égal au minimum."}>
                  <NumberField label="Plafond par commande" factor={100} unit="€" nullable placeholder="Aucun" value={form.commissionMaxCents} invalid={Boolean(errors.commissionMaxCents)} onChange={(v) => set("commissionMaxCents", v)} />
                </Row>
              </div>
              {Number.isFinite(example) && (
                <p className="text-sm text-neutral-700">
                  Pour une commande de {euros(EXAMPLE_CENTS)}, le salon vous doit <strong className="text-neutral-950">{euros(example)}</strong>. Le client payant au salon, ce montant est à lui facturer.
                </p>
              )}
            </>
          )}
        </SettingsCard>

        <div className="pt-4">
          <h2 className="text-lg font-bold text-neutral-950">Valeurs proposées aux salons</h2>
          <p className="text-sm text-neutral-600 mt-1">Un salon suit ces valeurs tant qu&apos;il ne les change pas. Imposez un réglage pour l&apos;appliquer à tous.</p>
        </div>
        {SECTIONS.map((section) => (
          <SettingsCard key={section.id} id={section.id} icon={section.icon} title={section.title} description={section.description}>
            <div className="divide-y divide-neutral-100">
              {section.fields.map((field) => (
                <ShopSettingRow
                  key={field.key}
                  field={field}
                  settings={form.venueDefaults}
                  error={errors[`venueDefaults.${field.key}`]}
                  onChange={(v) => setDefault(field.key, v)}
                  lock={{ active: form.lockedKeys.includes(field.key), onToggle: () => toggleLock(field.key) }}
                />
              ))}
            </div>
          </SettingsCard>
        ))}

        <SaveBar isDirty={isDirty} isSaving={save.isPending} errorCount={errorCount} onReset={reset} onSave={() => save.mutate()} />
      </form>
    </div>
  );
}
