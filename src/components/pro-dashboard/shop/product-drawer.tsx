"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { VAT_OPTIONS } from "@/modules/activities/vat";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Drawer } from "@/components/pro-dashboard/ui/drawer";
import { FormInput, FormSelect, FormTextarea, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { Alert } from "@/components/ui/alert";
import { ImageUploader } from "@/components/ui/image-uploader";
import { NumberField } from "@/components/ui/number-field";
import { productSchema } from "@/lib/validations/checkout.schema";
import type { ProProduct } from "@/modules/pro/products.service";
import type { ProShopOverview } from "@/modules/shop/shop.service";
import { proShopKeys } from "./shop-queries";

function initialForm(p: ProProduct | null) {
  return {
    name: p?.name ?? "",
    brand: p?.brand ?? "",
    category: p?.category ?? "",
    priceCents: p?.priceCents ?? (NaN as number | null),
    vatRateBps: p?.vatRateBps ?? 2000,
    trackStock: p ? p.stock !== null : true,
    stock: (p?.stock ?? 0) as number | null,
    lowStockThreshold: (p?.lowStockThreshold ?? 3) as number | null,
    isActive: p?.isActive ?? true,
    description: p?.description ?? "",
    usageTips: p?.usageTips ?? "",
    ingredients: p?.ingredients ?? "",
    size: p?.size ?? "",
    manufacturer: p?.manufacturer ?? "",
    ean: p?.ean ?? "",
    images: p?.images ?? [],
    isOnline: p?.isOnline ?? false,
    isFeatured: p?.isFeatured ?? false,
    maxPerOrder: p?.maxPerOrder ?? null,
    order: (p?.order ?? 0) as number | null,
  };
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 pt-6 first:pt-0 border-t border-neutral-200 first:border-t-0">
      <legend className="sr-only">{title}</legend>
      <h4 className="text-base font-bold text-neutral-950" aria-hidden>
        {title}
      </h4>
      {children}
    </fieldset>
  );
}

function Labeled({ label, helper, error, children }: { label: string; helper?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-semibold text-neutral-800 uppercase tracking-wider">{label}</span>
      {children}
      {error ? <p className="text-sm text-rose-600">{error}</p> : helper && <p className="text-sm text-neutral-500">{helper}</p>}
    </div>
  );
}

interface ProductDrawerProps {
  /** null = nouveau produit. */
  product: ProProduct | null;
  isOpen: boolean;
  rules: ProShopOverview["rules"] | undefined;
  onClose: () => void;
}

/** Monter avec une `key` par produit : le brouillon part des valeurs enregistrées. */
export function ProductDrawer({ product, isOpen, rules, onClose }: ProductDrawerProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => initialForm(product));
  const [isUploading, setIsUploading] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  // Le stock ne part qu'à la création ou quand le suivi change : le reste passe par le journal du stock
  const trackingChanged = !product || form.trackStock !== (product.stock !== null);
  const { trackStock, stock, ...fields } = form;
  const payload = { ...fields, ...(trackingChanged ? { stock: trackStock ? stock : null } : {}) };
  const parsed = productSchema.safeParse(payload);
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
  if (!Number.isFinite(form.priceCents)) errors.priceCents = "Indiquez un prix.";
  if (errors.stock || errors.lowStockThreshold) errors.stock = "Indiquez un nombre entier.";
  if (errors.order) errors.order = "Indiquez un nombre entier.";
  if (form.isOnline) {
    if (rules?.requirePhoto && form.images.length === 0) errors.images = "Une photo est nécessaire pour vendre en ligne.";
    if (rules?.requireDescription && !form.description.trim()) errors.description = "Une description est nécessaire pour vendre en ligne.";
  }
  const error = (key: string) => (showErrors ? errors[key] : undefined);

  const save = useMutation({
    mutationFn: async () => (product ? apiClient.patch(`/pro/products/${product.id}`, payload) : apiClient.post("/pro/products", payload)),
    onSuccess: () => {
      toast.success(product ? "Produit mis à jour." : "Produit ajouté.");
      queryClient.invalidateQueries({ queryKey: proShopKeys.products });
      queryClient.invalidateQueries({ queryKey: proShopKeys.shop });
      onClose();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  const submit = () => {
    setShowErrors(true);
    if (Object.keys(errors).length > 0) toast.error("Certains champs sont à corriger.");
    else if (!save.isPending && !isUploading) save.mutate();
  };

  const categories = [...new Set([...(rules?.categories ?? []), form.category].filter(Boolean))];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={product ? "Modifier le produit" : "Nouveau produit"}
      width="lg"
      footer={
        <div className="flex justify-end gap-2 w-full">
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Annuler
          </button>
          <button type="button" disabled={save.isPending || isUploading} onClick={submit} className="btn btn-primary">
            {isUploading ? "Envoi des photos..." : save.isPending ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      }
    >
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {product?.moderationStatus === "REJECTED" && (
          <Alert variant="error" title="À corriger avant la mise en ligne" description={product.moderationNote ?? undefined} />
        )}
        {product?.moderationStatus === "PENDING" && product.isOnline && (
          <Alert variant="info" description="Fiche en cours de vérification. Elle apparaîtra dans votre boutique dès qu'elle sera validée." />
        )}

        <Group title="Produit">
          <FormInput label="Nom" required value={form.name} error={error("name")} maxLength={120} onChange={(e) => set("name", e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput label="Marque" value={form.brand} maxLength={80} onChange={(e) => set("brand", e.target.value)} />
            <FormInput label="Contenance" placeholder="250 ml" value={form.size} maxLength={40} onChange={(e) => set("size", e.target.value)} />
            <Labeled label="Prix TTC" error={error("priceCents")}>
              <NumberField label="Prix TTC" factor={100} unit="€" value={form.priceCents} invalid={Boolean(error("priceCents"))} onChange={(v) => set("priceCents", v)} />
            </Labeled>
            <FormSelect label="TVA" options={VAT_OPTIONS} value={String(form.vatRateBps)} onChange={(e) => set("vatRateBps", Number(e.target.value))} />
          </div>
          <FormSelect
            label="Rayon"
            placeholder="Choisir ou créer un rayon"
            options={categories.map((c) => ({ value: c, label: c }))}
            value={form.category}
            searchable
            clearable
            creatable
            createPrompt="Créer le rayon"
            onCreateNew={(q) => set("category", q.trim().slice(0, 60))}
            onChange={(e) => set("category", e.target.value ?? "")}
          />
          <ToggleSwitch checked={form.isActive} onChange={(v) => set("isActive", v)} label="En vente au salon" description="Désactivé, le produit disparaît de la caisse et de la boutique." />
        </Group>

        <Group title="Stock">
          <ToggleSwitch checked={form.trackStock} onChange={(v) => set("trackStock", v)} label="Suivre le stock" description="Il baisse à chaque vente. La vente est bloquée en cas de rupture." />
          {form.trackStock && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {trackingChanged ? (
                <Labeled label="Quantité actuelle" error={error("stock")}>
                  <NumberField label="Quantité actuelle" value={form.stock} onChange={(v) => set("stock", v)} />
                </Labeled>
              ) : (
                <Labeled label="Disponible" helper="Modifiable depuis « Stock », dans la liste.">
                  <p className="h-11 flex items-center text-sm font-semibold tabular-nums text-neutral-900">{product?.stock}</p>
                </Labeled>
              )}
              <Labeled label="Alerte à partir de">
                <NumberField label="Alerte à partir de" value={form.lowStockThreshold} onChange={(v) => set("lowStockThreshold", v)} />
              </Labeled>
            </div>
          )}
        </Group>

        <Group title="Boutique en ligne">
          <ToggleSwitch
            checked={form.isOnline}
            onChange={(v) => set("isOnline", v)}
            label="Vendre en ligne"
            description={rules?.moderation === "ALL" ? "La fiche est vérifiée par Prestalinea avant d'apparaître." : "Le produit apparaît dans votre boutique dès l'enregistrement."}
          />
          {form.isOnline && (
            <>
              <Labeled label="Photos" error={error("images")}>
                <ImageUploader value={form.images} max={rules?.maxImagesPerProduct ?? 5} onUploadingChange={setIsUploading} onChange={(update) => setForm((prev) => ({ ...prev, images: update(prev.images) }))} />
              </Labeled>
              <FormTextarea label="Description" rows={4} maxLength={3000} value={form.description} error={error("description")} onChange={(e) => set("description", e.target.value)} />
              <FormTextarea label="Conseils d'utilisation" rows={2} maxLength={1500} value={form.usageTips} onChange={(e) => set("usageTips", e.target.value)} />
              <FormTextarea label="Composition" rows={2} maxLength={3000} helper="Recopiez la liste des ingrédients de l'emballage." value={form.ingredients} onChange={(e) => set("ingredients", e.target.value)} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput label="Fabricant" value={form.manufacturer} maxLength={160} onChange={(e) => set("manufacturer", e.target.value)} />
                <FormInput label="Code-barres" inputMode="numeric" value={form.ean} error={error("ean")} onChange={(e) => set("ean", e.target.value.replace(/\D/g, "").slice(0, 14))} />
                <Labeled label="Maximum par commande" helper="Vide : limite de la boutique." error={error("maxPerOrder")}>
                  <NumberField label="Maximum par commande" nullable placeholder="Automatique" value={form.maxPerOrder} onChange={(v) => set("maxPerOrder", v)} />
                </Labeled>
                <Labeled label="Position" helper="Les plus petits numéros en premier." error={error("order")}>
                  <NumberField label="Position" value={form.order} onChange={(v) => set("order", v)} />
                </Labeled>
              </div>
              <ToggleSwitch checked={form.isFeatured} onChange={(v) => set("isFeatured", v)} label="Mettre en avant" description="En tête de boutique, sur votre fiche et pendant la réservation." />
            </>
          )}
        </Group>
      </form>
    </Drawer>
  );
}
