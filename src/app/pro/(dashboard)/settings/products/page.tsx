"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Archive, Pencil, Plus, RefreshCw, ShoppingBag, Trash2 } from "lucide-react";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { FormInput, FormSelect, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
import type { ProProduct } from "@/modules/pro/products.service";

const PRODUCTS_KEY = ["pro", "products"] as const;

const VAT_OPTIONS = [
  { value: "2000", label: "20 % (taux normal)" },
  { value: "1000", label: "10 %" },
  { value: "550", label: "5,5 %" },
  { value: "210", label: "2,1 %" },
];

interface FormState {
  name: string;
  brand: string;
  category: string;
  price: string;
  vatRateBps: string;
  trackStock: boolean;
  stock: string;
  lowStockThreshold: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  brand: "",
  category: "",
  price: "",
  vatRateBps: "2000",
  trackStock: true,
  stock: "0",
  lowStockThreshold: "3",
  isActive: true,
};

function toForm(p: ProProduct): FormState {
  return {
    name: p.name,
    brand: p.brand ?? "",
    category: p.category ?? "",
    price: (p.priceCents / 100).toFixed(2),
    vatRateBps: String(p.vatRateBps),
    trackStock: p.stock !== null,
    stock: String(p.stock ?? 0),
    lowStockThreshold: String(p.lowStockThreshold),
    isActive: p.isActive,
  };
}

const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export default function ProductsSettingsPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ProProduct | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [toDelete, setToDelete] = useState<ProProduct | null>(null);

  const { data: products = [], isLoading, isError, refetch } = useQuery({
    queryKey: PRODUCTS_KEY,
    queryFn: async () => (await apiClient.get<{ products: ProProduct[] }>("/pro/products")).data.products,
    staleTime: 30_000,
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        brand: form.brand.trim() || null,
        category: form.category.trim() || null,
        priceCents: Math.round(parseFloat(form.price.replace(",", ".")) * 100),
        vatRateBps: Number(form.vatRateBps),
        stock: form.trackStock ? Math.max(0, parseInt(form.stock, 10) || 0) : null,
        lowStockThreshold: Math.max(0, parseInt(form.lowStockThreshold, 10) || 0),
        isActive: form.isActive,
      };
      if (editing === "new") return (await apiClient.post("/pro/products", payload)).data;
      return (await apiClient.patch(`/pro/products/${(editing as ProProduct).id}`, payload)).data;
    },
    onSuccess: () => {
      toast.success(editing === "new" ? "Produit ajouté." : "Produit mis à jour.");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const remove = useMutation({
    mutationFn: async (id: string) =>
      (await apiClient.delete<{ result: "deleted" | "archived" }>(`/pro/products/${id}`)).data.result,
    onSuccess: (result) => {
      toast.success(
        result === "archived"
          ? "Produit déjà vendu : il est archivé pour garder l'historique des tickets."
          : "Produit supprimé."
      );
      setToDelete(null);
      queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const openNew = () => {
    setForm(EMPTY_FORM);
    setEditing("new");
  };
  const openEdit = (p: ProProduct) => {
    setForm(toForm(p));
    setEditing(p);
  };

  const priceValid = !Number.isNaN(parseFloat(form.price.replace(",", "."))) && parseFloat(form.price.replace(",", ".")) >= 0;
  const canSave = form.name.trim().length >= 2 && priceValid && !save.isPending;
  const lowStockCount = products.filter((p) => p.isActive && p.isLowStock).length;

  return (
    <div className="p-4 sm:p-8 container mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">Produits en vente</h1>
          <p className="text-sm sm:text-base text-neutral-500 mt-0.5">
            Les produits que vous revendez au salon. Ils apparaissent dans la caisse et le stock baisse à chaque vente.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn btn-primary btn-sm flex items-center gap-1.5 self-start sm:self-auto">
          <Plus className="w-4 h-4" />
          <span>Ajouter un produit</span>
        </button>
      </div>

      {lowStockCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          {lowStockCount} produit{lowStockCount > 1 ? "s" : ""} bientôt en rupture.
        </div>
      )}

      {isError ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-800 text-sm">
          <span>Impossible de charger vos produits.</span>
          <button type="button" onClick={() => refetch()} className="btn btn-outline btn-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : isLoading ? (
        <div className="rounded-xl bg-white border border-neutral-200 p-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 rounded-lg bg-neutral-100 animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Aucun produit pour l'instant"
          description="Ajoutez les soins, shampoings ou accessoires que vous vendez au salon pour les encaisser en un clic."
          action={{ label: "Ajouter un produit", onClick: openNew }}
        />
      ) : (
        <div className="rounded-xl bg-white border border-neutral-200 shadow-2xs overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-neutral-500 border-b border-neutral-200">
              <tr>
                <th className="p-3.5 font-semibold">Produit</th>
                <th className="p-3.5 font-semibold text-right">Prix TTC</th>
                <th className="p-3.5 font-semibold text-right">TVA</th>
                <th className="p-3.5 font-semibold text-right">Stock</th>
                <th className="p-3.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {products.map((p) => (
                <tr key={p.id} className={p.isActive ? "" : "opacity-55"}>
                  <td className="p-3.5">
                    <div className="font-semibold text-neutral-950">{p.name}</div>
                    <div className="text-xs text-neutral-500">
                      {[p.brand, p.category].filter(Boolean).join(" · ") || "—"}
                      {!p.isActive && " · Archivé"}
                    </div>
                  </td>
                  <td className="p-3.5 text-right tabular-nums font-semibold">{euros(p.priceCents)}</td>
                  <td className="p-3.5 text-right tabular-nums text-neutral-600">
                    {(p.vatRateBps / 100).toLocaleString("fr-FR")} %
                  </td>
                  <td className="p-3.5 text-right tabular-nums">
                    {p.stock === null ? (
                      <span className="text-neutral-400">Non suivi</span>
                    ) : (
                      <span className={p.isLowStock ? "text-amber-700 font-semibold" : "text-neutral-800"}>{p.stock}</span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => openEdit(p)} className="btn btn-outline btn-xs flex items-center gap-1">
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setToDelete(p)}
                        className="btn btn-ghost btn-xs text-neutral-500 hover:text-rose-700"
                        aria-label={`Supprimer ${p.name}`}
                      >
                        {p.isActive ? <Trash2 className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouveau produit" : "Modifier le produit"}
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn btn-ghost">
              Annuler
            </button>
            <button type="button" disabled={!canSave} onClick={() => save.mutate()} className="btn btn-primary">
              {save.isPending ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) save.mutate();
          }}
        >
          <FormInput label="Nom" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} />
          <div className="grid grid-cols-2 gap-3">
            <FormInput label="Marque" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
            <FormInput label="Catégorie" placeholder="Soin, Coiffage…" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormInput
              label="Prix TTC (€)"
              required
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              error={form.price && !priceValid ? "Prix invalide" : undefined}
            />
            <FormSelect
              label="TVA"
              options={VAT_OPTIONS}
              value={form.vatRateBps}
              onChange={(e) => setForm({ ...form, vatRateBps: String(e?.target?.value ?? e) })}
            />
          </div>
          <ToggleSwitch
            checked={form.trackStock}
            onChange={(trackStock) => setForm({ ...form, trackStock })}
            label="Suivre le stock"
            description="Le stock baisse à chaque vente et la caisse bloque la vente en cas de rupture."
          />
          {form.trackStock && (
            <div className="grid grid-cols-2 gap-3">
              <FormInput label="Quantité en stock" inputMode="numeric" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              <FormInput label="Alerte à partir de" inputMode="numeric" value={form.lowStockThreshold} onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })} />
            </div>
          )}
          <ToggleSwitch
            checked={form.isActive}
            onChange={(isActive) => setForm({ ...form, isActive })}
            label="En vente"
            description="Un produit retiré de la vente n'apparaît plus en caisse."
          />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={toDelete !== null}
        title="Supprimer ce produit ?"
        description={
          <>
            <strong>{toDelete?.name}</strong> sera retiré de la caisse. S&apos;il a déjà été vendu, il sera archivé pour
            conserver l&apos;historique de vos tickets.
          </>
        }
        confirmLabel="Supprimer"
        tone="danger"
        isPending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
