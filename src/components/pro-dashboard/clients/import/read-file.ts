import { decodeText, parseCsv } from "@/modules/pro/client-import/csv";
import { MAX_FILE_BYTES } from "@/modules/pro/client-import/columns";

/** Le fichier est lu dans le navigateur : seules les colonnes choisies partent au serveur. */

export interface FileSheet {
  name: string;
  rows: string[][];
}

export class FileProblem extends Error {}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  return String(value).trim();
}

export async function readClientFile(file: File): Promise<FileSheet[]> {
  if (file.size > MAX_FILE_BYTES) throw new FileProblem("Fichier trop lourd : 5 Mo maximum.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "xls") throw new FileProblem("Ancien format Excel (.xls). Ouvrez-le dans Excel, puis enregistrez-le en .xlsx ou en CSV.");
  if (!["xlsx", "csv", "txt", "tsv"].includes(extension ?? "")) throw new FileProblem("Choisissez un fichier Excel (.xlsx) ou CSV.");

  let sheets: FileSheet[];
  try {
    if (extension === "xlsx") {
      const { default: readExcel } = await import("read-excel-file/browser");
      sheets = (await readExcel(file)).map((s) => ({ name: s.sheet, rows: s.data.map((row) => row.map(cellText)) }));
    } else {
      sheets = [{ name: file.name, rows: parseCsv(decodeText(new Uint8Array(await file.arrayBuffer()))) }];
    }
  } catch {
    throw new FileProblem("Ce fichier est illisible. S'il est protégé par un mot de passe, retirez-le, puis réessayez.");
  }
  const filled = sheets.filter((s) => s.rows.some((row) => row.some(Boolean)));
  if (!filled.length) throw new FileProblem("Ce fichier est vide.");
  // La feuille la plus longue d'abord : c'est presque toujours la liste des clients
  return filled.sort((a, b) => b.rows.length - a.rows.length);
}
