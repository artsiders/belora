"use client";

import { useEstablishment } from "@/contexts/pro-establishment-context";
import React, { useState } from "react";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import {
  FormInput,
  FormSelect,
  FormTextarea,
  FormCheckbox,
  Checkbox,
} from "@/components/pro-dashboard/ui/form-controls";
import {
  ProService,
  ProServiceCategory,
  ProStaffMember,
  ProResource,
} from "@/lib/data/pro-mock-data";
import { processingWindow } from "@/modules/availability/capacity";
import { serviceCapacitySchema } from "@/lib/validations/service.schema";
import { minutesToTimeString } from "@/modules/availability/time-utils";

const EXAMPLE_START = 10 * 60;

/** « 10:00 – 10:30 avec le client », puis la pose, puis la fin : le salon voit l'effet de ses réglages. */
function TimingPreview({ duration, pause, start }: { duration: number; pause: number; start: number | null }) {
  const window = processingWindow({ durationMinutes: duration, processingTimeMinutes: pause, processingStartMinutes: start });
  if (!window) return null;
  const parts = [
    { from: 0, to: window.start, label: "avec le client" },
    { from: window.start, to: window.end, label: "pose, libre pour un autre client", free: true },
    { from: window.end, to: duration, label: "avec le client" },
  ].filter((p) => p.to > p.from);
  return (
    <div className="rounded-lg border border-neutral-200 p-3.5 text-sm">
      <p className="font-semibold text-neutral-900">Pour un rendez-vous à 10:00</p>
      <ul className="mt-2 space-y-1">
        {parts.map((p) => (
          <li key={p.from} className="flex gap-3">
            <span className="num shrink-0 text-neutral-900">
              {minutesToTimeString(EXAMPLE_START + p.from)} – {minutesToTimeString(EXAMPLE_START + p.to)}
            </span>
            <span className={p.free ? "text-primary-700 font-medium" : "text-neutral-600"}>{p.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const CHOICE_CLASS =
  "flex items-center gap-2.5 p-2 rounded-lg border border-neutral-200 bg-white text-sm cursor-pointer hover:bg-neutral-50 transition-colors";

interface ServiceEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  service?: ProService | null;
  categories: ProServiceCategory[];
  staffList: ProStaffMember[];
  resourceList: ProResource[];
  onSave: (service: ProService) => void;
}

interface InnerFormProps {
  service?: ProService | null;
  categories: ProServiceCategory[];
  staffList: ProStaffMember[];
  resourceList: ProResource[];
  onSave: (service: ProService) => void;
  onClose: () => void;
}

function ServiceEditInnerForm({
  service,
  categories,
  staffList,
  resourceList,
  onSave,
  onClose,
}: InnerFormProps) {
  const [name, setName] = useState(service?.name || "");
  const [categoryId, setCategoryId] = useState(
    service?.categoryId || categories[0]?.id || ""
  );
  const [durationMinutes, setDurationMinutes] = useState(
    service?.durationMinutes || 45
  );
  const [breakDurationMinutes, setBreakDurationMinutes] = useState(
    service?.breakDurationMinutes || 0
  );
  const [breakStart, setBreakStart] = useState(service?.breakStartMinutes?.toString() ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [priceEuros, setPriceEuros] = useState(service?.priceEuros || 50);
  const isHealth = useEstablishment().currentEstablishment?.isHealth;
  const [depositRequired, setDepositRequired] = useState(
    service ? service.depositRequired : false
  );
  const [depositAmountEuros, setDepositAmountEuros] = useState(
    service ? service.depositAmountEuros : 15
  );
  const [assignedStaffIds, setAssignedStaffIds] = useState<string[]>(
    service?.assignedStaffIds.length ? service.assignedStaffIds : staffList.map((s) => s.id)
  );
  const [requiredResourceIds, setRequiredResourceIds] = useState<string[]>(service?.requiredResourceIds ?? []);
  const [description, setDescription] = useState(service?.description || "");

  const breakStartMinutes = breakDurationMinutes > 0 && breakStart.trim() !== "" ? Number(breakStart) : null;

  const toggle = (id: string) => (prev: string[]) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsed = serviceCapacitySchema.safeParse({ durationMinutes, breakDurationMinutes, breakStartMinutes });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
    if (staffList.length > 0 && assignedStaffIds.length === 0) found.staff = "Choisissez au moins une personne.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const cleanSlug = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "-").slice(0, 15);
    const savedService: ProService = {
      id: service?.id || `srv-${cleanSlug}`,
      name: name.trim(),
      categoryId: categoryId || categories[0]?.id || "cat-1",
      durationMinutes: Number(durationMinutes),
      breakDurationMinutes: Number(breakDurationMinutes),
      breakStartMinutes,
      priceEuros: Number(priceEuros),
      depositRequired,
      depositAmountEuros: depositRequired ? Number(depositAmountEuros) : 0,
      // Toute l'équipe cochée : les futures recrues seront habilitées aussi
      assignedStaffIds: staffList.every((m) => assignedStaffIds.includes(m.id)) ? [] : assignedStaffIds,
      requiredResourceIds,
      description: description.trim(),
    };

    onSave(savedService);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Nom & Catégorie */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormInput
          label="Nom de la prestation"
          placeholder="Ex : Balayage Végétal & Brushing"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <FormSelect
          label="Catégorie"
          searchable
          placeholder="Sélectionner une catégorie..."
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          options={categories.map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          required
        />
      </div>

      {/* Durée, Temps de pose, Prix */}
      <div className="grid grid-cols-1 gap-3">
        <FormInput
          type="number"
          label="Durée totale (min)"
          error={errors.durationMinutes}
          value={durationMinutes}
          onChange={(e) => setDurationMinutes(Number(e.target.value))}
          min={5}
          step={5}
          required
        />

        <FormInput
          type="number"
          label="Dont temps de pose (min)"
          helper="Pendant la pose, la personne peut prendre un autre client."
          error={errors.breakDurationMinutes}
          value={breakDurationMinutes}
          onChange={(e) => setBreakDurationMinutes(Number(e.target.value))}
          min={0}
          step={5}
        />

        {breakDurationMinutes > 0 && (
          <>
            <FormInput
              type="number"
              label="La pose commence après (min)"
              helper="Laissez vide pour la placer au milieu."
              error={errors.breakStartMinutes}
              value={breakStart}
              onChange={(e) => setBreakStart(e.target.value)}
              min={0}
              step={5}
            />
            <TimingPreview duration={durationMinutes} pause={breakDurationMinutes} start={breakStartMinutes} />
          </>
        )}

        <FormInput
          type="number"
          label="Prix TTC (€)"
          value={priceEuros}
          onChange={(e) => setPriceEuros(Number(e.target.value))}
          min={0}
          step={1}
          required
        />
      </div>

      {/* Acompte en ligne */}
      {!isHealth && (
      <div className="p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/60 space-y-3">
        <FormCheckbox
          label="Exiger un acompte à la réservation en ligne"
          description="S'applique si vous avez choisi l'acompte en ligne dans les paramètres de l'établissement."
          checked={depositRequired}
          onChange={(e) => setDepositRequired(e.target.checked)}
        />

        {depositRequired && (
          <div className="max-w-xs ps-7">
            <FormInput
              type="number"
              label="Montant de l'acompte (€)"
              value={depositAmountEuros}
              onChange={(e) => setDepositAmountEuros(Number(e.target.value))}
              min={1}
              max={priceEuros}
            />
          </div>
        )}
      </div>
      )}

      {/* Personnes habilitées */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-neutral-800 uppercase tracking-wider">Qui peut la faire</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {staffList.map((st) => (
            <label key={st.id} className={CHOICE_CLASS}>
              <Checkbox checked={assignedStaffIds.includes(st.id)} onChange={() => setAssignedStaffIds(toggle(st.id))} />
              <span className="truncate font-medium text-neutral-800">{st.name}</span>
            </label>
          ))}
        </div>
        {errors.staff && <p className="text-sm text-rose-600">{errors.staff}</p>}
      </fieldset>

      {/* Cabine ou poste requis */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-neutral-800 uppercase tracking-wider">Cabine ou poste nécessaire</legend>
        {resourceList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {resourceList.map((r) => (
              <label key={r.id} className={CHOICE_CLASS}>
                <Checkbox checked={requiredResourceIds.includes(r.id)} onChange={() => setRequiredResourceIds(toggle(r.id))} />
                <span className="truncate font-medium text-neutral-800">{r.name}</span>
              </label>
            ))}
          </div>
        )}
        <p className="text-sm text-neutral-500">
          {resourceList.length === 0
            ? "Ajoutez vos cabines avec le bouton « Cabines et postes » de la page Prestations."
            : requiredResourceIds.length === 0
              ? "Rien de coché : la prestation se réserve sans cabine."
              : requiredResourceIds.length === 1
                ? "Réservable seulement quand cette place est libre."
                : "Réservable quand l'une de ces places est libre."}
        </p>
      </fieldset>

      {/* Description de la prestation */}
      <FormTextarea
        label="Description détaillée (visible sur la fiche publique)"
        placeholder="Détails du rituel, étapes de soin, produits utilisés..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      {/* Footer Boutons */}
      <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200">
        <button
          type="button"
          onClick={onClose}
          className="btn btn-outline btn-sm"
        >
          Annuler
        </button>
        <button type="submit" className="btn btn-primary btn-sm">
          {service ? "Enregistrer les modifications" : "Créer la prestation"}
        </button>
      </div>
    </form>
  );
}

export function ServiceEditModal({
  isOpen,
  onClose,
  service,
  categories,
  staffList,
  resourceList,
  onSave,
}: ServiceEditModalProps) {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={service ? "Modifier la prestation" : "Ajouter une prestation"}
      description="Définissez les détails, la durée, le tarif et les conditions de réservation en ligne."
      maxWidth="lg"
    >
      <ServiceEditInnerForm
        key={service?.id || "new"}
        service={service}
        categories={categories}
        staffList={staffList}
        resourceList={resourceList}
        onSave={onSave}
        onClose={onClose}
      />
    </Modal>
  );
}
