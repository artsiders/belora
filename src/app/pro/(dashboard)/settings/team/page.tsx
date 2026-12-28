"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Clock, Plus, AlertCircle, RefreshCw, Calendar, KeyRound, UserMinus } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { STAFF_PERMISSIONS } from "@/modules/pro/access";
import { StaffAccessModal } from "@/components/pro-dashboard/settings/staff-access-modal";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { PlanLimitNotice, usePlanLimit } from "@/components/pro-dashboard/subscription/plan-limit-notice";
import { Badge } from "@/components/pro-dashboard/ui/badge";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { FormInput, Checkbox } from "@/components/pro-dashboard/ui/form-controls";
import { FormattedStaffWithSchedules } from "@/modules/pro/settings.service";

interface TeamData {
  team: FormattedStaffWithSchedules[];
  former: { id: string; name: string; role: string }[];
  canManage: boolean;
}

function errorMessage(err: unknown, fallback: string) {
  const message = err && typeof err === "object" && "error" in err ? (err as { error: unknown }).error : null;
  return typeof message === "string" ? message : fallback;
}

function accessSummary({ account, permissions }: FormattedStaffWithSchedules) {
  if (account === "NONE") return "Aucun compte";
  if (account === "PENDING") return "Invitation envoyée";
  if (permissions.length === 0) return "Son agenda uniquement";
  if (permissions.length === STAFF_PERMISSIONS.length) return "Tout, sauf la gestion";
  return `Son agenda et ${permissions.length} accès`;
}

export default function TeamSettingsPage() {
  const queryClient = useQueryClient();

  const [editingStaff, setEditingStaff] = useState<FormattedStaffWithSchedules | null>(null);
  const [accessStaff, setAccessStaff] = useState<FormattedStaffWithSchedules | null>(null);
  const [leavingStaff, setLeavingStaff] = useState<FormattedStaffWithSchedules | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("");
  const [newStaffColor, setNewStaffColor] = useState("#82385a");

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["pro", "settings", "team"],
    queryFn: async () => {
      const res = await apiClient.get<TeamData>("/pro/settings/team");
      return res.data;
    },
    staleTime: 60_000,
  });
  const staffList = data?.team ?? [];
  const former = data?.former ?? [];
  const { subscription, limit, isBlocked } = usePlanLimit("staff", staffList.length);

  const refreshTeam = () => {
    for (const key of [["pro", "settings", "team"], ["pro", "staff"], ["pro", "services"], ["pro", "subscription"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const removeMutation = useMutation({
    mutationFn: (staff: FormattedStaffWithSchedules) => apiClient.delete(`/pro/settings/team/${staff.id}`),
    onSuccess: (_, staff) => {
      refreshTeam();
      toast.success(`${staff.name} ne fait plus partie de l'équipe.`);
    },
    onError: (err) => toast.error(errorMessage(err, "Le retrait a échoué. Réessayez.")),
    onSettled: () => setLeavingStaff(null),
  });

  const restoreMutation = useMutation({
    mutationFn: (staff: { id: string; name: string }) => apiClient.post(`/pro/settings/team/${staff.id}/restore`),
    onSuccess: (_, staff) => {
      refreshTeam();
      toast.success(`${staff.name} est de retour dans l'équipe.`);
    },
    onError: (err) => toast.error(errorMessage(err, "Le retour a échoué. Réessayez.")),
  });

  const updateScheduleMutation = useMutation({
    mutationFn: async ({
      staffId,
      schedules,
    }: {
      staffId: string;
      schedules: FormattedStaffWithSchedules["schedules"];
    }) => {
      const res = await apiClient.patch<{ staffMember: FormattedStaffWithSchedules }>(
        `/pro/settings/team/${staffId}`,
        { schedules }
      );
      return res.data.staffMember;
    },
    onSuccess: (updated) => {
      refreshTeam();
      toast.success(`Planning de ${updated.name} mis à jour avec succès.`);
      setEditingStaff(null);
    },
    onError: (err) => toast.error(errorMessage(err, "Erreur lors de la mise à jour.")),
  });

  const createStaffMutation = useMutation({
    mutationFn: async (payload: { name: string; role: string; color: string }) => {
      const res = await apiClient.post<{ staffMember: FormattedStaffWithSchedules }>(
        "/pro/settings/team",
        payload
      );
      return res.data.staffMember;
    },
    onSuccess: (created) => {
      refreshTeam();
      toast.success(`Collaborateur ${created.name} ajouté.`);
      setIsInviteModalOpen(false);
      setNewStaffName("");
      setNewStaffRole("");
    },
    onError: (err) => toast.error(errorMessage(err, "Erreur lors de la création.")),
  });

  const handleDayScheduleChange = (
    dayOfWeek: number,
    field: "isActive" | "plannedStart" | "plannedEnd",
    val: boolean | string
  ) => {
    if (!editingStaff) return;
    setEditingStaff({
      ...editingStaff,
      schedules: editingStaff.schedules.map((sch) =>
        sch.dayOfWeek === dayOfWeek ? { ...sch, [field]: val } : sch
      ),
    });
  };

  const handleSaveStaffSchedule = () => {
    if (!editingStaff) return;
    updateScheduleMutation.mutate({
      staffId: editingStaff.id,
      schedules: editingStaff.schedules,
    });
  };

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffRole.trim()) return;
    createStaffMutation.mutate({
      name: newStaffName.trim(),
      role: newStaffRole.trim(),
      color: newStaffColor,
    });
  };

  const hasError = isError || Boolean(error);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      {/* Titre */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-950">
            Gestion du Temps de Travail & Équipe
          </h1>
          <p className="text-sm sm:text-base text-neutral-500 mt-0.5">
            Plannings individuels, horaires hebdomadaires et congés des collaborateurs.
          </p>
        </div>

        {data?.canManage && <button
          type="button"
          onClick={() => setIsInviteModalOpen(true)}
          className="btn btn-primary btn-sm flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un collaborateur</span>
        </button>}
      </div>

      {/* État d'erreur */}
      {hasError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-800 text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>Impossible de charger l&apos;équipe. Veuillez vérifier votre connexion.</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn btn-outline btn-xs flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      )}

      {/* Chargement chirurgical inline */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="p-5 rounded-xl bg-white border border-neutral-200 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-slate-200 animate-pulse" />
                <div className="space-y-2">
                  <div className="h-4 w-32 bg-slate-200 rounded animate-pulse" />
                  <div className="h-3 w-24 bg-slate-100 rounded animate-pulse" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : staffList.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-white border border-neutral-200 space-y-3">
          <p className="text-neutral-600 font-medium text-sm sm:text-base">
            Aucun membre d&apos;équipe configuré.
          </p>
          <button
            type="button"
            onClick={() => setIsInviteModalOpen(true)}
            className="btn btn-primary btn-sm"
          >
            Ajouter un collaborateur
          </button>
        </div>
      ) : (
        /* Grille des Membres d'Équipe */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {staffList.map((staff) => {
            const activeDays = staff.schedules
              .filter((sch) => sch.isActive)
              .map((sch) => sch.dayName.slice(0, 3))
              .join(", ");

            return (
              <div
                key={staff.id}
                className="p-5 rounded-xl bg-white border border-neutral-200 shadow-2xs space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-full overflow-hidden bg-neutral-200 shrink-0 border border-neutral-200">
                      <Image
                        src={staff.avatar}
                        alt={staff.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm sm:text-base text-neutral-950">
                        {staff.name}
                      </h3>
                      <p className="text-sm text-neutral-500 font-medium">
                        {staff.role}
                      </p>
                      {staff.email && <p className="text-sm text-neutral-400 mt-0.5">{staff.email}</p>}
                    </div>
                  </div>

                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 mt-1 border border-white shadow-2xs"
                    style={{ backgroundColor: staff.color }}
                    title="Couleur d'agenda"
                  />
                </div>

                {/* Horaires et Présence */}
                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-100 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 text-neutral-700">
                    <Clock className="w-3.5 h-3.5 text-neutral-500" />
                    <span>
                      Plage habituelle :{" "}
                      <strong>
                        {staff.presenceToday.plannedStart} -{" "}
                        {staff.presenceToday.plannedEnd}
                      </strong>
                    </span>
                  </div>
                  <Badge
                    variant={staff.presenceToday.clockedIn ? "success" : "neutral"}
                    size="sm"
                  >
                    {staff.presenceToday.clockedIn ? "Présent(e)" : "Non pointé"}
                  </Badge>
                </div>

                {/* Jours travaillés, accès et actions */}
                <div className="space-y-3 pt-1 text-sm text-neutral-600">
                  <p>
                    Jours : <strong>{activeDays || "Aucun jour actif"}</strong>
                  </p>
                  {data?.canManage && (
                    <p>
                      Accès : <strong>{staff.isOwner ? "Gérant, accès complet" : accessSummary(staff)}</strong>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {data?.canManage && !staff.isOwner && (
                      <button
                        type="button"
                        onClick={() => setAccessStaff(staff)}
                        aria-label={`${staff.account === "NONE" ? "Inviter" : "Régler les accès de"} ${staff.name}`}
                        className="btn btn-outline btn-xs flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3 text-neutral-500" aria-hidden />
                        <span>{staff.account === "NONE" ? "Inviter" : "Accès"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingStaff(staff)}
                      className="btn btn-outline btn-xs flex items-center gap-1"
                    >
                      <Calendar className="w-3 h-3 text-neutral-500" />
                      <span>Modifier planning</span>
                    </button>
                    {data?.canManage && staffList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLeavingStaff(staff)}
                        aria-label={`Retirer ${staff.name} de l'équipe`}
                        className="btn btn-outline btn-xs flex items-center gap-1"
                      >
                        <UserMinus className="w-3 h-3 text-neutral-500" aria-hidden />
                        <span>Retirer</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {former.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-neutral-950">Anciens collaborateurs</h2>
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white px-5">
            {former.map((staff) => (
              <li key={staff.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-neutral-900">{staff.name}</p>
                  <p className="truncate text-sm text-neutral-500">{staff.role}</p>
                </div>
                {data?.canManage && (
                  <button
                    type="button"
                    disabled={restoreMutation.isPending}
                    onClick={() => restoreMutation.mutate(staff)}
                    aria-label={`Réintégrer ${staff.name}`}
                    className="btn btn-outline btn-xs shrink-0"
                  >
                    Réintégrer
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {accessStaff && <StaffAccessModal staff={accessStaff} onClose={() => setAccessStaff(null)} onSaved={refreshTeam} />}

      <ConfirmModal
        isOpen={leavingStaff !== null}
        title={`Retirer ${leavingStaff?.name ?? ""} de l'équipe ?`}
        description={
          <>
            Vos clients ne pourront plus réserver avec cette personne. Ses anciens rendez-vous gardent son nom.
            {leavingStaff?.isOwner
              ? " C'est votre propre fiche : vous gardez l'accès à cet espace."
              : leavingStaff?.email && " Son compte n'aura plus accès à cet espace."}
          </>
        }
        confirmLabel="Retirer de l'équipe"
        tone="danger"
        isPending={removeMutation.isPending}
        onConfirm={() => leavingStaff && removeMutation.mutate(leavingStaff)}
        onClose={() => setLeavingStaff(null)}
      />

      {/* Modale d'Édition du Planning d'un Collaborateur */}
      {editingStaff && (
        <Modal
          isOpen={Boolean(editingStaff)}
          onClose={() => setEditingStaff(null)}
          title={`Planning hebdomadaire de ${editingStaff.name}`}
          description="Configurez les jours travaillés et plages horaires planifiées."
          maxWidth="md"
          footer={
            <div className="flex justify-end gap-2 w-full">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="btn btn-outline btn-sm"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveStaffSchedule}
                disabled={updateScheduleMutation.isPending}
                className="btn btn-primary btn-sm"
              >
                {updateScheduleMutation.isPending
                  ? "Enregistrement..."
                  : "Enregistrer le planning"}
              </button>
            </div>
          }
        >
          <div className="divide-y divide-neutral-100 space-y-3">
            {editingStaff.schedules.map((sch) => (
              <div
                key={sch.dayOfWeek}
                className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <label
                  htmlFor={`sch-${editingStaff.id}-${sch.dayOfWeek}`}
                  className="flex items-center gap-2 cursor-pointer select-none w-32"
                >
                  <Checkbox
                    id={`sch-${editingStaff.id}-${sch.dayOfWeek}`}
                    checked={sch.isActive}
                    onChange={(e) =>
                      handleDayScheduleChange(
                        sch.dayOfWeek,
                        "isActive",
                        e.target.checked
                      )
                    }
                  />
                  <span className="font-semibold text-neutral-800">
                    {sch.dayName}
                  </span>
                </label>

                {sch.isActive ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={sch.plannedStart}
                      onChange={(e) =>
                        handleDayScheduleChange(
                          sch.dayOfWeek,
                          "plannedStart",
                          e.target.value
                        )
                      }
                      className="input input-sm font-semibold"
                    />
                    <span className="text-neutral-400 font-medium">à</span>
                    <input
                      type="time"
                      value={sch.plannedEnd}
                      onChange={(e) =>
                        handleDayScheduleChange(
                          sch.dayOfWeek,
                          "plannedEnd",
                          e.target.value
                        )
                      }
                      className="input input-sm font-semibold"
                    />
                  </div>
                ) : (
                  <span className="text-sm text-neutral-400 italic">Repos</span>
                )}
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* Modale d'Ajout de Collaborateur */}
      <Modal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        title="Ajouter un collaborateur"
        description={limit === null ? undefined : `${staffList.length} sur ${limit} avec votre forfait.`}
        maxWidth="sm"
        footer={
          isBlocked ? undefined : <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setIsInviteModalOpen(false)}
              className="btn btn-outline btn-sm"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleCreateStaff}
              disabled={createStaffMutation.isPending}
              className="btn btn-primary btn-sm"
            >
              {createStaffMutation.isPending ? "Ajout..." : "Créer le collaborateur"}
            </button>
          </div>
        }
      >
        {isBlocked ? (
          <PlanLimitNotice kind="staff" subscription={subscription!} />
        ) : (
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <FormInput
            label="Nom & Prénom"
            placeholder="Ex : Maxime Morel"
            value={newStaffName}
            onChange={(e) => setNewStaffName(e.target.value)}
            required
            autoFocus
          />
          <FormInput
            label="Titre / Rôle"
            placeholder="Ex : Artisan Coloriste & Soins"
            value={newStaffRole}
            onChange={(e) => setNewStaffRole(e.target.value)}
            required
          />
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-neutral-800 uppercase tracking-wider block">
              Couleur sur l&apos;agenda
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={newStaffColor}
                onChange={(e) => setNewStaffColor(e.target.value)}
                className="w-10 h-10 rounded border border-neutral-300 p-0.5 cursor-pointer"
              />
              <span className="text-sm text-neutral-600 font-mono">
                {newStaffColor}
              </span>
            </div>
          </div>
        </form>
        )}
      </Modal>
    </div>
  );
}
