"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { ActivityFormModal, ADMIN_ACTIVITIES_KEY } from "@/components/admin/activities/activity-form-modal";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { ACTIVITIES_KEY } from "@/components/activities/use-activities";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { LoadError } from "@/components/ui/load-error";
import type { AdminActivity } from "@/modules/activities/activity.service";
import { vatLabel } from "@/modules/activities/vat";

/** Seules les règles qui s'écartent du cas courant sont écrites. */
function particularities(a: AdminActivity) {
  const list: string[] = [];
  if (!a.isActive) list.push("Masqué");
  if (a.isHealth) return [...list, "Métier de santé, numéro vérifié avant publication"].join(", ");
  if (a.requiresApproval) list.push("Validation avant publication");
  if (!a.shopAllowed) list.push("Pas de boutique");
  if (!a.clientNotes) list.push("Pas de message du client");
  return list.join(", ");
}

const commissionLabel = (rate: number | null) =>
  rate === null ? "Taux du forfait" : rate === 0 ? "Aucune" : `${(rate * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

export default function AdminActivitiesPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<{ activity: AdminActivity | null } | null>(null);
  const [toDelete, setToDelete] = useState<AdminActivity | null>(null);
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ADMIN_ACTIVITIES_KEY,
    queryFn: async () => (await apiClient.get<{ activities: AdminActivity[]; unassigned: number; healthEnabled: boolean }>("/admin/activities")).data,
    staleTime: 30_000,
  });
  const toggleHealth = useMutation({
    mutationFn: async (enabled: boolean) => apiClient.patch("/admin/health", { enabled }),
    onSuccess: (_, enabled) => {
      toast.success(enabled ? "Les cabinets de santé sont visibles." : "Les cabinets de santé sont masqués.");
      queryClient.invalidateQueries({ queryKey: ADMIN_ACTIVITIES_KEY });
      queryClient.invalidateQueries({ queryKey: ACTIVITIES_KEY });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admin/activities/${id}`),
    onSuccess: () => {
      toast.success("Métier supprimé.");
      setToDelete(null);
      queryClient.invalidateQueries({ queryKey: ADMIN_ACTIVITIES_KEY });
      queryClient.invalidateQueries({ queryKey: ACTIVITIES_KEY });
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  return (
    <div className="space-y-8 container mx-auto">
      <AdminPageHeader
        title="Métiers"
        description="Chaque métier a sa TVA, sa commission et ses règles. Il sert aussi de filtre dans la recherche."
        actions={
          <button type="button" onClick={() => setForm({ activity: null })} className="btn btn-dark btn-sm">
            <Plus className="w-4 h-4" />
            Ajouter un métier
          </button>
        }
      />

      {isError ? (
        <LoadError message="Impossible de charger les métiers." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : !data ? (
        <div className="h-72 rounded-xl bg-white border border-neutral-200 animate-pulse" aria-busy="true" />
      ) : (
        <>
          {data.unassigned > 0 && (
            <p className="text-sm text-neutral-700">
              {data.unassigned} établissement{data.unassigned > 1 ? "s n'ont" : " n'a"} pas encore choisi de métier. En attendant, la recherche se fie au nom de leurs prestations.
            </p>
          )}
          {data.activities.some((a) => a.isHealth) && (
            <div className="bg-white rounded-xl border border-neutral-200 p-5">
              <ToggleSwitch
                label="Cabinets de santé visibles du public"
                description="Désactivé, ils disparaissent du site et ne prennent plus de rendez-vous en ligne. Avant d'accueillir de vrais patients, faites confirmer par un juriste si un hébergement certifié est obligatoire."
                checked={data.healthEnabled}
                disabled={toggleHealth.isPending}
                onChange={(v) => toggleHealth.mutate(v)}
              />
            </div>
          )}
          <div className="relative bg-white rounded-xl border border-neutral-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Métier</th>
                  <th className="px-5 py-3 font-medium text-right">Établissements</th>
                  <th className="px-5 py-3 font-medium text-right">TVA</th>
                  <th className="px-5 py-3 font-medium">Commission</th>
                  <th className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data.activities.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3">
                      <span className={`font-semibold ${a.isActive ? "text-neutral-950" : "text-neutral-500"}`}>{a.name}</span>
                      {particularities(a) && <span className="block text-neutral-500">{particularities(a)}</span>}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{a.venueCount}</td>
                    <td className="px-5 py-3 text-right tabular-nums whitespace-nowrap">{vatLabel(a.vatRateBps)}</td>
                    <td className="px-5 py-3 whitespace-nowrap">{commissionLabel(a.commissionRate)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setForm({ activity: a })} className="btn btn-outline btn-xs">
                          Modifier
                        </button>
                        {a.venueCount === 0 && (
                          <button type="button" onClick={() => setToDelete(a)} className="btn btn-ghost btn-xs">
                            Supprimer
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {form && <ActivityFormModal activity={form.activity} nextOrder={data?.activities.length ?? 0} onClose={() => setForm(null)} />}
      <ConfirmModal
        isOpen={toDelete !== null}
        title={`Supprimer « ${toDelete?.name ?? ""} » ?`}
        description="Aucun établissement ne l'exerce. Il disparaît de l'inscription et de la recherche."
        confirmLabel="Supprimer"
        tone="danger"
        isPending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
