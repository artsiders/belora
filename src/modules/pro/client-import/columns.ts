/** Reconnaissance des colonnes du fichier et passage d'une ligne à une fiche à vérifier. */

export const IMPORT_FIELDS = [
  { value: "lastName", label: "Nom" },
  { value: "firstName", label: "Prénom" },
  { value: "fullName", label: "Prénom et nom" },
  { value: "reversedName", label: "Nom et prénom" },
  { value: "phone", label: "Téléphone" },
  { value: "otherPhone", label: "Autre téléphone" },
  { value: "email", label: "E-mail" },
  { value: "notes", label: "Notes", beautyOnly: true },
  { value: "visits", label: "Nombre de visites", beautyOnly: true },
  { value: "spent", label: "Total dépensé", beautyOnly: true },
  { value: "lastVisit", label: "Dernière visite", beautyOnly: true },
] as const satisfies { value: string; label: string; beautyOnly?: boolean }[];

export type ImportField = (typeof IMPORT_FIELDS)[number]["value"];
/** Champ de chaque colonne ; null : colonne ignorée. */
export type ColumnMapping = (ImportField | null)[];
export type ImportRecord = { line: number } & Partial<Record<ImportField, string>>;

export const MAX_IMPORT_ROWS = 5000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_LENGTH = 200;
export const MAX_NOTES = 1000;

/** Champs proposés : un cabinet de santé ne garde que l'identité et les coordonnées. */
export const importFields = (isHealth: boolean) => IMPORT_FIELDS.filter((f) => !isHealth || !("beautyOnly" in f));

const simplify = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const HEADERS: [ImportField, RegExp][] = [
  ["email", /\b(e ?mail|mail|courriel)\b/],
  ["lastVisit", /\b(dernier|derniere|last)\b.*\b(visite|rdv|rendez vous|passage|venue|visit)\b/],
  ["visits", /^((nb|nbre|nombre)( de)? |total )?(visites?|passages|rdv|rendez vous|visits)$/],
  ["spent", /^(ca|ca total|chiffre d affaires|(total|montant)( total)? ?(des )?(depenses?|achats?|depense)|depenses?( totales?| cumulees?)?|total spent)$/],
  ["notes", /\b(notes?|commentaires?|remarques?|observations?)\b/],
  ["firstName", /^(prenoms?|first ?name|given name)( (du |de la )?(client|cliente|patient))?$/],
  ["reversedName", /^noms? (et )?prenoms?$/],
  ["fullName", /^(nom complet|prenoms? (et )?noms?|full ?name|name|client|cliente|patient|contact)$/],
  ["lastName", /^(noms?|nom de famille|last ?name|surname|family name)( (du |de la )?(client|cliente|patient))?$/],
  ["phone", /\b(portable|mobile|gsm|cell)\b/],
  ["otherPhone", /\b(tel|telephone|phone|fixe)\b/],
];

const headerField = (text: string) => HEADERS.find(([, pattern]) => pattern.test(simplify(text)))?.[0] ?? null;

const looksLikeEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text);
const looksLikePhone = (text: string) => /^[+\d][\d\s().-]{7,}$/.test(text) && /^\d{8,15}$/.test(text.replace(/\D/g, "")) && !/^\d{4}-\d{2}-\d{2}/.test(text);

/** Ligne des titres (0 = première ligne), ou -1 si le fichier commence directement par les clients. */
export function findHeaderRow(rows: string[][]): number {
  let best = -1;
  let score = 0;
  rows.slice(0, 10).forEach((row, i) => {
    const found = new Set(row.map(headerField).filter(Boolean)).size;
    if (found > score) [best, score] = [i, found];
  });
  return best;
}

export function guessMapping(rows: string[][], headerRow: number): ColumnMapping {
  const samples = rows.slice(headerRow + 1).filter((r) => r.some(Boolean)).slice(0, 50);
  const width = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const used = new Set<ImportField>();
  const claim = (field: ImportField | null) => {
    if (!field || used.has(field)) return null;
    used.add(field);
    return field;
  };

  const mapping: ColumnMapping = Array.from({ length: width }, (_, c) =>
    claim(headerRow >= 0 ? headerField(rows[headerRow][c] ?? "") : null));

  // Colonnes sans titre reconnu : leur contenu parle parfois de lui-même
  const mostly = (c: number, test: (text: string) => boolean) => {
    const filled = samples.map((r) => r[c] ?? "").filter(Boolean);
    return filled.length > 0 && filled.filter(test).length / filled.length > 0.6;
  };
  mapping.forEach((field, c) => {
    if (field) return;
    if (mostly(c, looksLikeEmail)) mapping[c] = claim("email");
    else if (mostly(c, looksLikePhone)) mapping[c] = claim("phone") ?? claim("otherPhone");
  });

  // Un seul numéro : c'est le principal. Un « Nom » sans « Prénom » contient souvent les deux.
  const swap = (from: ImportField, to: ImportField) => {
    if (used.has(from) && !used.has(to)) mapping[mapping.indexOf(from)] = to;
  };
  swap("otherPhone", "phone");
  if (!used.has("firstName")) swap("lastName", "fullName");
  return mapping;
}

/** Il faut de quoi nommer le client et de quoi le joindre. */
export function mappingProblem(mapping: ColumnMapping): string | null {
  if (!mapping.some((f) => f === "lastName" || f === "firstName" || f === "fullName" || f === "reversedName")) return "Indiquez la colonne qui contient le nom.";
  if (!mapping.some((f) => f === "phone" || f === "otherPhone" || f === "email")) return "Indiquez la colonne du téléphone ou de l'e-mail.";
  return null;
}

/** Lignes du fichier, avec leur vrai numéro pour les retrouver dans Excel. Les lignes vides sont sautées. */
export function toRecords(rows: string[][], headerRow: number, mapping: ColumnMapping): ImportRecord[] {
  return rows.flatMap((row, i) => {
    if (i <= headerRow || !row.some(Boolean)) return [];
    const record: ImportRecord = { line: i + 1 };
    mapping.forEach((field, c) => {
      if (field && row[c]) record[field] = row[c].slice(0, field === "notes" ? MAX_NOTES : MAX_LENGTH);
    });
    return [record];
  });
}
