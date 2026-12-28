"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { MAX_IMPORT_ROWS } from "@/modules/pro/client-import/columns";
import { FileProblem, readClientFile, type FileSheet } from "./read-file";

export function FileStep({ clients, onRead }: { clients: string; onRead: (fileName: string, sheets: FileSheet[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [isReading, setIsReading] = useState(false);
  const [isOver, setIsOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file || isReading) return;
    setError(null);
    setIsReading(true);
    try {
      onRead(file.name, await readClientFile(file));
    } catch (err) {
      setError(err instanceof FileProblem ? err.message : "Ce fichier est illisible.");
    } finally {
      setIsReading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
        onDragLeave={() => setIsOver(false)}
        onDrop={(e) => { e.preventDefault(); setIsOver(false); void read(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-12 text-center transition-colors ${isOver ? "border-primary-600 bg-primary-50" : "border-neutral-300 bg-white"}`}
      >
        <FileSpreadsheet className="size-8 text-primary-600" aria-hidden />
        <div>
          <p className="text-base font-semibold text-neutral-950">Déposez votre fichier ici</p>
          <p className="mt-1 text-sm text-neutral-600">Excel (.xlsx) ou CSV, {MAX_IMPORT_ROWS.toLocaleString("fr-FR")} lignes et 5 Mo maximum</p>
        </div>
        <button type="button" onClick={() => input.current?.click()} disabled={isReading} className="btn btn-primary btn-sm">
          {isReading ? "Lecture du fichier…" : "Choisir un fichier"}
        </button>
        <input ref={input} type="file" accept=".xlsx,.xls,.csv,.txt,.tsv" aria-label="Fichier à importer" className="sr-only" tabIndex={-1} onChange={(e) => void read(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <p className="text-sm text-neutral-600">
        Vous vérifiez tout avant l&apos;enregistrement. Vos {clients} ne reçoivent aucun message.
      </p>
    </div>
  );
}
