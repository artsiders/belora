"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CalendarDays, LayoutList, ListOrdered, PanelTop, Plus, Search, Trash2, Type } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { SaveBar } from "@/components/pro-dashboard/establishment/settings/save-bar";
import { SettingsCard } from "@/components/pro-dashboard/establishment/settings/settings-card";
import { FormInput, FormTextarea, ToggleSwitch } from "@/components/pro-dashboard/ui/form-controls";
import { useSettingsForm } from "@/components/shop/use-settings-form";
import { Select } from "@/components/ui/select";
import { TagInput } from "@/components/ui/tag-input";
import { NumberField } from "@/components/ui/number-field";
import { HOME_SECTIONS, homeSettingsSchema, type HomeSectionId, type HomeSettings } from "@/modules/home/settings";

export const ADMIN_HOME_KEY = ["admin", "home"] as const;
export interface AdminHomeData {
  settings: HomeSettings;
  /** Salons qui peuvent servir d'exemple sur la page pro. */
  demoVenues: { slug: string; name: string; city: string }[];
}
const MAX_STEPS = 4;
const ICON_BUTTON = "w-9 h-9 flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-30 cursor-pointer disabled:cursor-default";

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function CountRow({ label, value, error, onChange }: { label: string; value: number; error?: string; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="text-sm font-semibold text-neutral-900">{label}</p>
        {error && <p className="text-sm text-rose-600 mt-0.5">{error}</p>}
      </div>
      <div className="w-24 shrink-0">
        <NumberField label={label} value={value} invalid={Boolean(error)} onChange={(v) => onChange(v ?? NaN)} />
      </div>
    </div>
  );
}

interface TextValue {
  accent: string;
  text?: string;
  items?: { title: string; text: string }[];
}

/** Textes d'une section : fin du titre, paragraphe et points forts selon la section. */
function TextBlock<T extends TextValue>({ id, value, errors, onChange }: { id: HomeSectionId; value: T; errors: Record<string, string>; onChange: (value: T) => void }) {
  const { label } = HOME_SECTIONS[id];
  const setItem = (index: number, changes: Partial<{ title: string; text: string }>) => onChange({ ...value, items: value.items?.map((x, i) => (i === index ? { ...x, ...changes } : x)) });
  return (
    <fieldset className="pt-5 border-t border-neutral-100 space-y-4">
      <legend className="sr-only">{label}</legend>
      <h3 className="text-base font-semibold text-neutral-950" aria-hidden>
        {label}
      </h3>
      <FormInput label="Fin du titre" value={value.accent} maxLength={60} error={errors[`${id}.accent`]} onChange={(e) => onChange({ ...value, accent: e.target.value })} />
      {value.text !== undefined && <FormTextarea label="Texte" rows={3} value={value.text} maxLength={400} error={errors[`${id}.text`]} onChange={(e) => onChange({ ...value, text: e.target.value })} />}
      {value.items?.map((item, i) => (
        <div key={i} className="grid grid-cols-1 sm:grid-cols-[14rem_minmax(0,1fr)] gap-2">
          <div>
            <input aria-label={`${label}, titre du point ${i + 1}`} aria-invalid={Boolean(errors[`${id}.items.${i}.title`]) || undefined} value={item.title} maxLength={50} onChange={(e) => setItem(i, { title: e.target.value })} className="input input-sm" />
            {errors[`${id}.items.${i}.title`] && <p className="mt-1 text-sm text-rose-600">Donnez un titre.</p>}
          </div>
          <input aria-label={`${label}, texte du point ${i + 1}`} value={item.text} maxLength={160} onChange={(e) => setItem(i, { text: e.target.value })} className="input input-sm" />
        </div>
      ))}
    </fieldset>
  );
}

/** Remonter avec une `key` pour repartir des valeurs enregistrées. */
export function HomeSettingsForm({ settings, demoVenues }: AdminHomeData) {
  const queryClient = useQueryClient();
  const { form, set, isDirty, errors, errorCount, reset } = useSettingsForm<HomeSettings>(settings, homeSettingsSchema);
  const patch = <K extends "sections" | "steps">(key: K, index: number, changes: Partial<HomeSettings[K][number]>) =>
    set(key, form[key].map((x, i) => (i === index ? { ...x, ...changes } : x)) as HomeSettings[K]);

  const save = useMutation({
    mutationFn: async () => (await apiClient.patch<{ settings: HomeSettings }>("/admin/home", form)).data.settings,
    onSuccess: (data) => {
      queryClient.setQueryData<AdminHomeData>(ADMIN_HOME_KEY, { settings: data, demoVenues });
      toast.success("Accueil mis à jour.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  return (
    <form
      noValidate
      className="space-y-6 max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (isDirty && errorCount === 0) save.mutate();
      }}
    >
      <SettingsCard id="hero" icon={Search} title="Haut de page" description="La recherche sur la grande photo.">
        <FormInput label="Titre pour Google" helper="Lu par les moteurs de recherche et les lecteurs d'écran. Il ne s'affiche pas sur la photo." value={form.heroTitle} maxLength={80} error={errors.heroTitle} onChange={(e) => set("heroTitle", e.target.value)} />
        <ToggleSwitch label="Recherche de produits" description="Ajoute le choix « Un produit » à côté de « Un rendez-vous »." checked={form.productSearch} onChange={(v) => set("productSearch", v)} />
      </SettingsCard>

      <SettingsCard id="sections" icon={LayoutList} title="Sections" description="Changez l'ordre, le titre ou masquez une section. Une section sans contenu ne s'affiche jamais.">
        <ol className="divide-y divide-neutral-100">
          {form.sections.map((s, i) => {
            const { label, title } = HOME_SECTIONS[s.id];
            return (
              <li key={s.id} className="py-3 first:pt-0 last:pb-0 grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_9rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
                <div className="flex">
                  <button type="button" disabled={i === 0} aria-label={`Monter ${label}`} onClick={() => set("sections", move(form.sections, i, i - 1))} className={ICON_BUTTON}>
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button type="button" disabled={i === form.sections.length - 1} aria-label={`Descendre ${label}`} onClick={() => set("sections", move(form.sections, i, i + 1))} className={ICON_BUTTON}>
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
                <span className={`text-sm font-semibold ${s.enabled ? "text-neutral-950" : "text-neutral-400"}`}>{label}</span>
                <input
                  aria-label={`Titre de la section ${label}`}
                  placeholder={title || "Sans titre"}
                  value={s.title}
                  maxLength={60}
                  disabled={!s.enabled}
                  onChange={(e) => patch("sections", i, { title: e.target.value })}
                  className="input input-sm col-span-3 sm:col-span-1 order-last sm:order-none"
                />
                <ToggleSwitch aria-label={`Afficher ${label}`} checked={s.enabled} onChange={(v) => patch("sections", i, { enabled: v })} />
              </li>
            );
          })}
        </ol>
        <div className="pt-4 border-t border-neutral-100 divide-y divide-neutral-100">
          <CountRow label="Salons affichés" value={form.venueCount} error={errors.venueCount && "Entre 2 et 12."} onChange={(v) => set("venueCount", v)} />
          <CountRow label="Produits affichés" value={form.productCount} error={errors.productCount && "Entre 2 et 20."} onChange={(v) => set("productCount", v)} />
        </div>
        <FormInput label="Texte du bandeau professionnels" value={form.proText} maxLength={200} error={errors.proText} onChange={(e) => set("proText", e.target.value)} />
      </SettingsCard>

      <SettingsCard id="texts" icon={Type} title="Textes des sections" description="Le début de chaque titre se change plus haut ; sa fin s'affiche en couleur.">
        <TagInput label="Ruban défilant" helper="Entrée pour ajouter un texte." value={form.marquee} max={12} maxLength={50} onChange={(v) => set("marquee", v)} />
        <TextBlock id="philosophy" value={form.philosophy} errors={errors} onChange={(v) => set("philosophy", v)} />
        <TextBlock id="simplicity" value={form.simplicity} errors={errors} onChange={(v) => set("simplicity", v)} />
        <TextBlock id="experience" value={form.experience} errors={errors} onChange={(v) => set("experience", v)} />
        <TextBlock id="team" value={form.team} errors={errors} onChange={(v) => set("team", v)} />
        <TextBlock id="gallery" value={form.gallery} errors={errors} onChange={(v) => set("gallery", v)} />
        <TextBlock id="cities" value={form.cities} errors={errors} onChange={(v) => set("cities", v)} />
      </SettingsCard>

      <SettingsCard id="steps" icon={ListOrdered} title="Comment ça marche" description={`Jusqu'à ${MAX_STEPS} étapes courtes.`}>
        <ol className="space-y-5">
          {form.steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="w-6 pt-3 text-sm font-bold text-neutral-500 tabular-nums">{i + 1}.</span>
              <div className="flex-1 min-w-0 space-y-2">
                <input aria-label={`Titre de l'étape ${i + 1}`} aria-invalid={Boolean(errors[`steps.${i}.title`]) || undefined} placeholder="Titre" value={s.title} maxLength={50} onChange={(e) => patch("steps", i, { title: e.target.value })} className="input input-sm" />
                {errors[`steps.${i}.title`] && <p className="text-sm text-rose-600">{errors[`steps.${i}.title`]}</p>}
                <input aria-label={`Texte de l'étape ${i + 1}`} placeholder="Texte" value={s.text} maxLength={160} onChange={(e) => patch("steps", i, { text: e.target.value })} className="input input-sm" />
              </div>
              <button type="button" aria-label={`Supprimer l'étape ${i + 1}`} onClick={() => set("steps", form.steps.filter((_, x) => x !== i))} className={ICON_BUTTON}>
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ol>
        {form.steps.length < MAX_STEPS && (
          <button type="button" onClick={() => set("steps", [...form.steps, { title: "", text: "" }])} className="btn btn-outline btn-sm">
            <Plus className="w-4 h-4" />
            Ajouter une étape
          </button>
        )}
      </SettingsCard>

      <SettingsCard id="menu" icon={PanelTop} title="Menu du téléphone" description="Sur ordinateur, les métiers sont dans le filtre rond. Seuls ceux exercés par au moins un salon apparaissent ; leur ordre se règle dans « Métiers ».">
        <CountRow label="Métiers affichés" value={form.menuActivities} error={errors.menuActivities && "Entre 0 et 10."} onChange={(v) => set("menuActivities", v)} />
      </SettingsCard>

      <SettingsCard id="pro" icon={CalendarDays} title="Page pro" description="L'agenda d'exemple montre l'équipe, les prestations et les prix d'un salon, jamais ses clients. Demandez son accord au salon avant de le choisir.">
        <Select
          label="Salon montré en exemple"
          value={form.proDemo}
          onChange={(v) => set("proDemo", v)}
          options={[
            { value: "auto", label: "Choix automatique" },
            { value: "none", label: "Masquer l'agenda d'exemple" },
            ...demoVenues.map((v) => ({ value: v.slug, label: v.name, sublabel: v.city })),
            ...(["auto", "none", ...demoVenues.map((v) => v.slug)].includes(form.proDemo) ? [] : [{ value: form.proDemo, label: "Salon indisponible" }]),
          ]}
        />
      </SettingsCard>

      <SaveBar isDirty={isDirty} isSaving={save.isPending} errorCount={errorCount} onReset={reset} onSave={() => save.mutate()} />
    </form>
  );
}
