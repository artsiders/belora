"use client";

import { Select } from "@/components/ui/select";
import { importFields, type ColumnMapping, type ImportField } from "@/modules/pro/client-import/columns";
import { FormCheckbox } from "@/components/pro-dashboard/ui/form-controls";
import type { FileSheet } from "./read-file";

interface Props {
  sheets: FileSheet[];
  sheetIndex: number;
  onSheet: (index: number) => void;
  headerRow: number;
  onHeader: (hasHeader: boolean) => void;
  mapping: ColumnMapping;
  onMapping: (mapping: ColumnMapping) => void;
  isHealth: boolean;
}

export function ColumnsStep({ sheets, sheetIndex, onSheet, headerRow, onHeader, mapping, onMapping, isHealth }: Props) {
  const { rows } = sheets[sheetIndex];
  const samples = rows.slice(headerRow + 1).filter((r) => r.some(Boolean));
  const options = [{ value: "", label: "Ne pas importer" }, ...importFields(isHealth).map((f) => ({ value: f.value as string, label: f.label }))];
  // Une colonne sans aucune valeur n'a rien à importer
  const columns = mapping.map((_, c) => c).filter((c) => samples.some((r) => r[c]));

  const assign = (column: number, value: string) => {
    const field = (value || null) as ImportField | null;
    onMapping(mapping.map((current, c) => (c === column ? field : field && current === field ? null : current)));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        {sheets.length > 1 && (
          <div className="sm:w-72">
            <Select label="Feuille" value={String(sheetIndex)} onChange={(v) => onSheet(Number(v))} options={sheets.map((s, i) => ({ value: String(i), label: s.name }))} />
          </div>
        )}
        <FormCheckbox label="Le fichier a une ligne de titres" checked={headerRow >= 0} onChange={(e) => onHeader(e.target.checked)} />
      </div>
      <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
        {columns.map((c) => {
          const title = (headerRow >= 0 && rows[headerRow][c]) || `Colonne ${c + 1}`;
          return (
            <li key={c} className="grid gap-3 p-4 sm:grid-cols-2 sm:items-center sm:gap-6 sm:px-6">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-neutral-950">{title}</p>
                <p className="truncate text-sm text-neutral-600">{samples.map((r) => r[c]).filter(Boolean).slice(0, 3).join(" · ")}</p>
              </div>
              <Select aria-label={`Contenu de la colonne ${title}`} value={mapping[c] ?? ""} onChange={(v) => assign(c, v)} options={options} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
