"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { venueWords } from "@/modules/health/health";
import { MAX_IMPORT_ROWS, findHeaderRow, guessMapping, importFields, mappingProblem, toRecords, type ColumnMapping } from "@/modules/pro/client-import/columns";
import type { PlannedRow } from "@/modules/pro/client-import/plan";
import { CheckStep, canComplete } from "./check-step";
import { ColumnsStep } from "./columns-step";
import { FileStep } from "./file-step";
import type { FileSheet } from "./read-file";

const STEPS = ["Fichier", "Colonnes", "Vérification"];
const TIMEOUT = 60_000;
const count = (n: number, one: string, many: string) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
const messageOf = (err: unknown) => (err as { error?: string } | null)?.error ?? "Une erreur est survenue. Réessayez.";

export function ClientImport() {
  const isHealth = Boolean(useEstablishment().currentEstablishment?.isHealth);
  const words = venueWords(isHealth);
  const queryClient = useQueryClient();

  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<FileSheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerRow, setHeaderRow] = useState(-1);
  const [mapping, setMapping] = useState<ColumnMapping>([]);
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  const [completeExisting, setCompleteExisting] = useState(true);

  const rows = sheets[sheetIndex]?.rows ?? [];
  const records = step > 0 ? toRecords(rows, headerRow, mapping) : [];

  const check = useMutation({
    mutationFn: async () => (await apiClient.post<{ rows: PlannedRow[] }>("/pro/clients/import/check", { records }, { timeout: TIMEOUT })).data.rows,
    onSuccess: () => {
      setAccepted(new Set());
      setStep(2);
    },
  });
  const save = useMutation({
    mutationFn: async () =>
      (await apiClient.post<{ created: number; completed: number }>("/pro/clients/import", { records, completeExisting, acceptedLines: [...accepted] }, { timeout: TIMEOUT })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pro", "clients"] });
      setStep(3);
    },
  });

  const openSheet = (list: FileSheet[], index: number, header = findHeaderRow(list[index].rows)) => {
    const allowed = new Set<string>(importFields(isHealth).map((f) => f.value));
    setSheetIndex(index);
    setHeaderRow(header);
    setMapping(guessMapping(list[index].rows, header).map((f) => (f && allowed.has(f) ? f : null)));
    check.reset();
  };
  const restart = () => {
    setSheets([]);
    setStep(0);
    check.reset();
    save.reset();
  };

  const planned = check.data ?? [];
  const toCreate = planned.filter((r) => r.status === "new").length + accepted.size;
  const toComplete = completeExisting ? planned.filter(canComplete).length : 0;
  const problem =
    records.length > MAX_IMPORT_ROWS
      ? `Ce fichier a ${records.length.toLocaleString("fr-FR")} lignes : ${MAX_IMPORT_ROWS.toLocaleString("fr-FR")} maximum. Coupez-le en plusieurs fichiers.`
      : records.length === 0 ? "Aucune ligne à importer sous les titres." : mappingProblem(mapping);

  return (
    <div className="flex-1 overflow-y-auto bg-neutral-50">
      <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <Link href="/pro/clients" className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700 hover:text-primary-700">
            <ArrowLeft className="size-4" aria-hidden /> Fichier {words.clients}
          </Link>
          <h1 className="mt-3 text-2xl font-bold text-neutral-950">Importer vos {words.clients}</h1>
          {step > 0 && step < 3 && <p className="mt-1 truncate text-sm text-neutral-600">{fileName}</p>}
        </div>

        {step < 3 && (
          <ol className="flex gap-6 border-b border-neutral-200">
            {STEPS.map((label, i) => (
              <li key={label} aria-current={i === step ? "step" : undefined} className={`-mb-px border-b-2 pb-3 text-sm font-semibold ${i === step ? "border-primary-600 text-neutral-950" : "border-transparent text-neutral-500"}`}>
                {i + 1}. {label}
              </li>
            ))}
          </ol>
        )}

        {step === 0 && (
          <FileStep
            clients={words.clients}
            onRead={(name, list) => {
              setFileName(name);
              setSheets(list);
              openSheet(list, 0);
              setStep(1);
            }}
          />
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-neutral-600">Vérifiez ce que contient chaque colonne.</p>
            <ColumnsStep
              sheets={sheets}
              sheetIndex={sheetIndex}
              onSheet={(i) => openSheet(sheets, i)}
              headerRow={headerRow}
              onHeader={(has) => openSheet(sheets, sheetIndex, has ? Math.max(findHeaderRow(rows), rows.findIndex((r) => r.some(Boolean))) : -1)}
              mapping={mapping}
              onMapping={setMapping}
              isHealth={isHealth}
            />
            <Actions
              error={problem ?? (check.isError ? messageOf(check.error) : null)}
              back={{ label: "Changer de fichier", onClick: restart }}
              next={{ label: check.isPending ? "Vérification…" : `Vérifier ${count(records.length, "ligne", "lignes")}`, onClick: () => check.mutate(), disabled: Boolean(problem) || check.isPending }}
            />
          </>
        )}

        {step === 2 && (
          <>
            <CheckStep rows={planned} accepted={accepted} onAccepted={setAccepted} completeExisting={completeExisting} onCompleteExisting={setCompleteExisting} />
            <Actions
              note={toCreate && toComplete ? `${count(toComplete, "fiche existante sera aussi complétée", "fiches existantes seront aussi complétées")}.` : null}
              error={save.isError ? messageOf(save.error) : null}
              back={{ label: "Revoir les colonnes", onClick: () => { save.reset(); setStep(1); }, disabled: save.isPending }}
              next={{
                label: save.isPending
                  ? "Import en cours…"
                  : toCreate ? `Créer ${count(toCreate, "fiche", "fiches")}` : toComplete ? `Compléter ${count(toComplete, "fiche", "fiches")}` : "Rien à importer",
                onClick: () => save.mutate(),
                disabled: save.isPending || (!toCreate && !toComplete),
              }}
            />
          </>
        )}

        {step === 3 && save.data && (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
            <Check className="size-8 text-emerald-700" aria-hidden />
            <h2 className="mt-4 text-xl font-bold text-neutral-950">Import terminé</h2>
            <ul className="mt-2 space-y-1 text-base text-neutral-700">
              <li>{count(save.data.created, "fiche créée", "fiches créées")}</li>
              {save.data.completed > 0 && <li>{count(save.data.completed, "fiche complétée", "fiches complétées")}</li>}
              {planned.some((r) => r.status === "invalid") && <li>{count(planned.filter((r) => r.status === "invalid").length, "ligne ignorée", "lignes ignorées")}</li>}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/pro/clients" className="btn btn-primary btn-sm">Voir le fichier {words.clients}</Link>
              <button type="button" onClick={restart} className="btn btn-outline btn-sm">Importer un autre fichier</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface Action {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

function Actions({ note, error, back, next }: { note?: string | null; error: string | null; back: Action; next: Action }) {
  return (
    <div className="sticky bottom-0 -mx-4 border-t border-neutral-200 bg-neutral-50 px-4 py-4 sm:-mx-6 sm:px-6">
      {note && <p className="mb-3 text-sm text-neutral-600">{note}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={back.onClick} disabled={back.disabled} className="btn btn-outline btn-sm">{back.label}</button>
        <button type="button" onClick={next.onClick} disabled={next.disabled} className="btn btn-primary btn-sm">{next.label}</button>
      </div>
    </div>
  );
}
