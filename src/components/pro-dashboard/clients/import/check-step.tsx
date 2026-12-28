"use client";

import { useState } from "react";
import { Checkbox, FormCheckbox } from "@/components/pro-dashboard/ui/form-controls";
import type { PlannedRow } from "@/modules/pro/client-import/plan";

const PAGE = 50;
type Group = "new" | "existing" | "conflict" | "invalid";

/** Une ligne répétée n'a rien à décider : elle est montrée avec les fiches déjà connues. */
export const groupOf = (row: PlannedRow): Group => (row.status === "repeated" ? "existing" : row.status);

/** Fiche déjà au fichier à laquelle cette ligne apporte quelque chose. */
export const canComplete = (row: PlannedRow) => row.status === "existing" && Boolean(row.detail?.startsWith("À compléter"));

interface Props {
  rows: PlannedRow[];
  accepted: Set<number>;
  onAccepted: (lines: Set<number>) => void;
  completeExisting: boolean;
  onCompleteExisting: (value: boolean) => void;
}

export function CheckStep({ rows, accepted, onAccepted, completeExisting, onCompleteExisting }: Props) {
  const groups = Map.groupBy(rows, groupOf);
  const tabs = ([
    ["new", "À créer", "Ces fiches seront créées."],
    ["existing", "Doublons", "Ces personnes sont déjà dans votre fichier, ou répétées dans celui que vous importez. Aucune fiche n'est créée en double."],
    ["conflict", "À vérifier", "Même téléphone ou même e-mail qu'une autre personne. Cochez celles qui ont vraiment leur propre fiche, par exemple dans une même famille."],
    ["invalid", "Ignorées", "Il manque le nom, ou de quoi joindre la personne. Corrigez ces lignes dans votre fichier si vous voulez les importer."],
  ] as const).filter(([key]) => groups.has(key));
  const [tab, setTab] = useState<Group>(groups.has("conflict") ? "conflict" : tabs[0][0]);
  const [shown, setShown] = useState(PAGE);
  const list = groups.get(tab) ?? [];
  const allAccepted = tab === "conflict" && list.every((r) => accepted.has(r.line));

  const toggle = (line: number) => {
    const next = new Set(accepted);
    if (!next.delete(line)) next.add(line);
    onAccepted(next);
  };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Lignes du fichier" className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => { setTab(key); setShown(PAGE); }}
            className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${tab === key ? "border-primary-600 bg-primary-600 text-white" : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400"}`}
          >
            {label} <span className="tabular-nums">({groups.get(key)!.length.toLocaleString("fr-FR")})</span>
          </button>
        ))}
      </div>
      <p className="text-sm text-neutral-600">{tabs.find(([key]) => key === tab)![2]}</p>

      {tab === "existing" && list.some(canComplete) && (
        <FormCheckbox
          label="Compléter les informations qui manquent"
          description="Ce que vous avez déjà saisi n'est jamais remplacé."
          checked={completeExisting}
          onChange={(e) => onCompleteExisting(e.target.checked)}
        />
      )}
      {tab === "conflict" && list.length > 1 && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => onAccepted(new Set(allAccepted ? [] : list.map((r) => r.line)))}>
          {allAccepted ? "Tout décocher" : "Tout cocher"}
        </button>
      )}

      <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
        {list.slice(0, shown).map((row) => {
          const content = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-neutral-950">{row.name || "Sans nom"}</span>
                <span className="block truncate text-sm text-neutral-600">{[row.phone, row.email].filter(Boolean).join(" · ") || "Aucune coordonnée"}</span>
                {row.detail && <span className="block text-sm text-neutral-800">{row.detail}</span>}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-neutral-500">Ligne {row.line}</span>
            </>
          );
          return (
            <li key={row.line}>
              {tab === "conflict" ? (
                <label className="flex cursor-pointer items-center gap-4 px-4 py-3 sm:px-6">
                  <Checkbox checked={accepted.has(row.line)} onChange={() => toggle(row.line)} />
                  {content}
                </label>
              ) : (
                <div className="flex items-center gap-4 px-4 py-3 sm:px-6">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {list.length > shown && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setShown(shown + PAGE)}>
          Voir plus ({(list.length - shown).toLocaleString("fr-FR")} restantes)
        </button>
      )}
    </div>
  );
}
