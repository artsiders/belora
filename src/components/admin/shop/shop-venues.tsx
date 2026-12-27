"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { NumberField } from "@/components/ui/number-field";
import type { AdminShopOverview } from "@/modules/shop/admin-shop.service";
import { euros } from "@/modules/shop/format";
import { ADMIN_SHOP_KEY } from "./platform-shop-form";

type Venue = AdminShopOverview["venues"][number];
const percent = (rate: number) => `${(rate * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

function state(v: Venue) {
  if (v.isBlocked) return <span className="text-rose-700 font-semibold">Suspendue</span>;
  if (!v.isEnabled) return <span className="text-neutral-500">Fermée</span>;
  if (!v.inPlan) return <span className="text-amber-800">Hors forfait</span>;
  return <span className="text-emerald-800">Ouverte</span>;
}

function VenueModal({ venue, platformRate, onClose }: { venue: Venue; platformRate: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [isBlocked, setIsBlocked] = useState(venue.isBlocked);
  const [rate, setRate] = useState(venue.commissionRate);
  const isValid = rate === null || (rate >= 0 && rate <= 0.5);
  const save = useMutation({
    mutationFn: async () => apiClient.patch(`/admin/shop/venues/${venue.id}`, { shopBlocked: isBlocked, shopCommissionRate: rate }),
    onSuccess: () => {
      toast.success("Boutique mise à jour.");
      queryClient.invalidateQueries({ queryKey: ADMIN_SHOP_KEY });
      onClose();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={venue.name}
      maxWidth="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Annuler
          </button>
          <button type="button" disabled={!isValid || save.isPending} onClick={() => save.mutate()} className="btn btn-dark">
            {save.isPending ? "Enregistrement..." : "Enregistrer"}
          </button>
        </>
      }
    >
      <div className="space-y-6">
        <ToggleSwitch label="Suspendre cette boutique" description="Elle n'est plus visible. Le salon garde ses produits, sa caisse et ses commandes en cours." checked={isBlocked} onChange={setIsBlocked} />
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-neutral-900">Commission négociée</p>
          <NumberField label="Commission négociée" factor={0.01} unit="%" nullable placeholder={`Taux commun : ${percent(platformRate)}`} value={rate} invalid={!isValid} onChange={setRate} />
          <p className={`text-sm ${isValid ? "text-neutral-500" : "text-rose-600"}`}>{isValid ? "Vide : taux commun. S'applique aux prochaines commandes." : "Entre 0 et 50 %."}</p>
        </div>
      </div>
    </Modal>
  );
}

export function ShopVenues({ overview }: { overview: AdminShopOverview }) {
  const [editing, setEditing] = useState<Venue | null>(null);
  const { settings } = overview;
  return (
    <div className="relative bg-white rounded-xl border border-neutral-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-neutral-500 border-b border-neutral-200">
          <tr>
            <th className="px-3 py-3 font-medium">Établissement</th>
            <th className="px-3 py-3 font-medium">Boutique</th>
            <th className="px-3 py-3 font-medium text-right">Produits en ligne</th>
            <th className="px-3 py-3 font-medium text-right">Commandes remises</th>
            <th className="px-3 py-3 font-medium text-right">Ventes</th>
            <th className="px-3 py-3 font-medium text-right">Commission due</th>
            <th className="px-3 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {overview.venues.map((v) => (
            <tr key={v.id}>
              <td className="px-3 py-3 font-medium text-neutral-900">
                <Link href={`/venue/${v.slug}`} target="_blank" className="hover:underline underline-offset-2">
                  {v.name}
                </Link>
              </td>
              <td className="px-3 py-3 whitespace-nowrap">{state(v)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{v.onlineProducts}</td>
              <td className="px-3 py-3 text-right tabular-nums">{v.orders}</td>
              <td className="px-3 py-3 text-right tabular-nums">{euros(v.salesCents)}</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {euros(v.commissionCents)}
                {v.commissionRate !== null && <span className="block text-neutral-500">{percent(v.commissionRate)} négocié</span>}
              </td>
              <td className="px-3 py-3 text-right">
                <button type="button" onClick={() => setEditing(v)} className="btn btn-outline btn-xs">
                  Régler
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <VenueModal venue={editing} platformRate={settings.commissionMode === "DISABLED" ? 0 : settings.commissionRate} onClose={() => setEditing(null)} />}
    </div>
  );
}
