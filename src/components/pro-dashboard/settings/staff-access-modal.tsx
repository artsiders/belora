"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { StaffPermission } from "@prisma/client";
import { Checkbox, FormInput } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { STAFF_PERMISSIONS } from "@/modules/pro/access";
import type { FormattedStaffWithSchedules } from "@/modules/pro/settings.service";

const FORM_ID = "staff-access-form";

interface StaffAccessModalProps {
  staff: FormattedStaffWithSchedules;
  onClose: () => void;
  onSaved: () => void;
}

/** Ce que le gérant ouvre à un collaborateur, et l'invitation à créer son compte. */
export function StaffAccessModal({ staff, onClose, onSaved }: StaffAccessModalProps) {
  const isHealth = useEstablishment().currentEstablishment?.isHealth;
  const [permissions, setPermissions] = useState<StaffPermission[]>(staff.permissions);
  const [email, setEmail] = useState(staff.email);
  const isActive = staff.account === "ACTIVE";
  const newEmail = !isActive && email.trim() && email.trim().toLowerCase() !== staff.email ? email.trim() : undefined;

  const save = useMutation({
    mutationFn: async (resend: boolean) =>
      (await apiClient.put<{ invitation: "NONE" | "SENT" | "FAILED" }>(`/pro/settings/team/${staff.id}/access`, { permissions, email: newEmail, resend })).data,
    onSuccess: ({ invitation }) => {
      onSaved();
      if (invitation === "FAILED") toast.error("Accès enregistrés, mais l'e-mail n'est pas parti. Renvoyez l'invitation dans un instant.");
      else toast.success(invitation === "SENT" ? `Invitation envoyée à ${email.trim()}.` : `Accès de ${staff.name} enregistrés.`);
      onClose();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  const toggle = (value: StaffPermission) =>
    setPermissions((list) => (list.includes(value) ? list.filter((p) => p !== value) : [...list, value]));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Accès de ${staff.name}`}
      description="Son agenda et son pointage sont toujours ouverts. Cochez ce que vous ajoutez."
      maxWidth="md"
      footer={
        <div className="flex justify-end gap-2 w-full">
          <button type="button" onClick={onClose} className="btn btn-outline btn-sm">
            Annuler
          </button>
          <button type="submit" form={FORM_ID} disabled={save.isPending} className="btn btn-primary btn-sm">
            {save.isPending ? "Enregistrement..." : newEmail ? "Enregistrer et inviter" : "Enregistrer"}
          </button>
        </div>
      }
    >
      <form
        id={FORM_ID}
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(false);
        }}
      >
        {isActive ? (
          <p className="text-sm text-neutral-600">
            Se connecte avec <strong className="text-neutral-900 break-all">{staff.email}</strong>
          </p>
        ) : (
          <div className="space-y-2">
            <FormInput
              type="email"
              label="Son adresse e-mail"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              helper={staff.account === "PENDING" ? "Invitation envoyée, mot de passe pas encore choisi." : "Elle recevra un lien pour choisir son mot de passe."}
            />
            {staff.account === "PENDING" && !newEmail && (
              <button type="button" disabled={save.isPending} onClick={() => save.mutate(true)} className="btn btn-outline btn-xs">
                Renvoyer l&apos;invitation
              </button>
            )}
          </div>
        )}

        <ul className="divide-y divide-neutral-100 border-y border-neutral-100">
          {STAFF_PERMISSIONS.filter((p) => !isHealth || p.value !== "SHOP").map((p) => (
            <li key={p.value}>
              <label className="group flex items-start gap-3 py-3 cursor-pointer">
                <Checkbox checked={permissions.includes(p.value)} onChange={() => toggle(p.value)} className="mt-0.5" />
                <span className="text-sm">
                  <span className="block font-semibold text-neutral-900">{p.label}</span>
                  <span className="block text-neutral-600">{p.description}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="text-sm text-neutral-600">L&apos;abonnement, le compte bancaire et la gestion de l&apos;équipe vous restent réservés.</p>
      </form>
    </Modal>
  );
}
