import { formatPhone, phoneKey } from "@/lib/phone";
import type { ImportRecord } from "./columns";

/** Décide du sort de chaque ligne, sans rien enregistrer. */

export interface ClientData {
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  notes: string | null;
  totalVisits: number;
  totalSpentCents: number;
  lastVisitAt: Date | null;
}

export type ExistingClient = ClientData & { id: string };

/**
 * new : fiche à créer ; existing : même personne déjà au fichier ; repeated : déjà vue plus haut ;
 * conflict : mêmes coordonnées mais autre nom, au salon de décider ; invalid : ligne inutilisable.
 */
export type RowStatus = "new" | "existing" | "repeated" | "conflict" | "invalid";

export interface PlannedRow {
  line: number;
  status: RowStatus;
  name: string;
  phone: string;
  email: string;
  detail: string | null;
}

export interface ImportPlan {
  rows: PlannedRow[];
  creations: { line: number; conflict: boolean; data: ClientData }[];
  completions: { id: string; data: Partial<ClientData> }[];
}

const simplify = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** « Dupont Marie » et « Marie DUPONT » désignent la même personne. */
const nameKey = (c: { firstName: string; lastName: string }) => simplify(`${c.firstName} ${c.lastName}`).split(" ").sort().join(" ");
const fullName = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

function splitName(text: string, lastNameFirst: boolean): { firstName: string; lastName: string } {
  const words = text.trim().split(/\s+/);
  const isUpper = (w: string) => /\p{Lu}{2}/u.test(w) && w === w.toUpperCase();
  const upper = words.filter(isUpper);
  // « DUPONT Marie » : le nom de famille est en capitales
  if (upper.length && upper.length < words.length) {
    return { firstName: words.filter((w) => !isUpper(w)).join(" "), lastName: upper.join(" ") };
  }
  if (lastNameFirst && words.length > 1) return { firstName: words.at(-1)!, lastName: words.slice(0, -1).join(" ") };
  return { firstName: words[0], lastName: words.slice(1).join(" ") };
}

function readPhone(text = ""): string {
  for (const part of text.split(/[/;,|]|\bou\b/)) {
    // Excel efface le zéro de tête d'un numéro enregistré comme un nombre
    const phone = part.trim().replace(/^([1-9]\d{8})(\.0)?$/, "0$1");
    const key = phoneKey(phone);
    if (/^\+?\d{8,15}$/.test(key) && /[1-9]/.test(key)) return formatPhone(phone);
  }
  return "";
}

const readEmail = (text = "") => {
  const email = text.trim().toLowerCase();
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;.]{2,}$/.test(email) ? email : null;
};

export function readCents(text = ""): number {
  const clean = text.replace(/[^\d.,]/g, "");
  const [, whole, decimals = ""] = clean.match(/^(.*?)(?:[.,](\d{1,2}))?$/) ?? [];
  const euros = Number((whole ?? "").replace(/[.,]/g, "") || 0);
  const cents = euros * 100 + Number(decimals.padEnd(2, "0") || 0);
  return cents <= 100_000_000 ? cents : 0;
}

export function readDate(text = "", now = new Date()): Date | null {
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const french = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  if (!iso && !french) return null;
  const [y, m, d] = iso ? iso.slice(1).map(Number) : [Number(french![3]), Number(french![2]), Number(french![1])];
  const year = y < 100 ? 2000 + y : y;
  const date = new Date(Date.UTC(year, m - 1, d, 12));
  const real = date.getUTCMonth() === m - 1 && date.getUTCDate() === d && year >= 1950;
  return real && date <= now ? date : null;
}

function readRecord(record: ImportRecord, now: Date): { data: ClientData; notice: string | null } {
  const joined = record.fullName || record.reversedName;
  const split = joined ? splitName(joined, !record.fullName) : { firstName: "", lastName: "" };
  const phone = readPhone(record.phone) || readPhone(record.otherPhone);
  const email = readEmail(record.email);
  const unread = [
    !phone && (record.phone || record.otherPhone) ? "téléphone illisible" : null,
    !email && record.email ? "e-mail illisible" : null,
  ].filter(Boolean);
  const visits = Math.min(Math.trunc(Number((record.visits ?? "").replace(",", ".")) || 0), 10_000);
  return {
    data: {
      firstName: record.firstName?.trim() || split.firstName,
      lastName: record.lastName?.trim() || split.lastName,
      phone,
      email,
      notes: record.notes?.trim() || null,
      totalVisits: Math.max(visits, 0),
      totalSpentCents: readCents(record.spent),
      lastVisitAt: readDate(record.lastVisit, now),
    },
    notice: unread.length ? `${unread.join(" et ")}, laissé de côté` : null,
  };
}

/** Ce que le fichier apprend sur une fiche, sans jamais remplacer une information déjà saisie. */
function missingData(current: ClientData, incoming: ClientData): Partial<ClientData> {
  const added: Partial<ClientData> = {};
  if (!current.phone && incoming.phone) added.phone = incoming.phone;
  if (!current.email && incoming.email) added.email = incoming.email;
  if (!current.notes && incoming.notes) added.notes = incoming.notes;
  if (!current.lastVisitAt && incoming.lastVisitAt) added.lastVisitAt = incoming.lastVisitAt;
  if (!current.totalVisits && !current.totalSpentCents) {
    if (incoming.totalVisits) added.totalVisits = incoming.totalVisits;
    if (incoming.totalSpentCents) added.totalSpentCents = incoming.totalSpentCents;
  }
  return added;
}

const ADDED_LABELS: Partial<Record<keyof ClientData, string>> = {
  phone: "téléphone", email: "e-mail", notes: "notes", lastVisitAt: "dernière visite", totalVisits: "visites", totalSpentCents: "dépenses",
};

interface Person {
  id: string | null;
  data: ClientData;
  added: Partial<ClientData>;
}

export function planImport(records: ImportRecord[], existing: ExistingClient[], now = new Date()): ImportPlan {
  const byContact = new Map<string, Person[]>();
  const contacts = (c: ClientData) => [c.phone && `t${phoneKey(c.phone)}`, c.email && `m${c.email.toLowerCase()}`].filter(Boolean) as string[];
  const index = (person: Person) => {
    for (const key of contacts(person.data)) {
      const list = byContact.get(key) ?? [];
      if (!list.includes(person)) byContact.set(key, [...list, person]);
    }
  };
  const known = existing.map(({ id, ...data }): Person => ({ id, data: { ...data }, added: {} }));
  known.forEach(index);

  const plan: ImportPlan = { rows: [], creations: [], completions: [] };
  for (const record of records) {
    const { data, notice } = readRecord(record, now);
    const row = { line: record.line, name: fullName(data), phone: data.phone, email: data.email ?? "" };
    const push = (status: RowStatus, detail: string | null) => plan.rows.push({ ...row, status, detail });

    if (!row.name) { push("invalid", "Nom manquant"); continue; }
    if (!data.phone && !data.email) { push("invalid", notice ? "Téléphone ou e-mail illisible" : "Ni téléphone ni e-mail"); continue; }

    const sameContact = [...new Set(contacts(data).flatMap((key) => byContact.get(key) ?? []))];
    const same = sameContact.find((p) => nameKey(p.data) === nameKey(data));
    if (same) {
      const added = missingData(same.data, data);
      Object.assign(same.data, added);
      Object.assign(same.added, added);
      index(same);
      const labels = Object.keys(added).map((k) => ADDED_LABELS[k as keyof ClientData]);
      if (same.id) push("existing", labels.length ? `À compléter : ${labels.join(", ")}` : "Rien à ajouter");
      else push("repeated", "Regroupé avec une ligne précédente");
      continue;
    }

    const person: Person = { id: null, data, added: {} };
    index(person);
    const other = sameContact[0];
    plan.creations.push({ line: record.line, conflict: Boolean(other), data });
    if (other) {
      const samePhone = data.phone && other.data.phone && phoneKey(other.data.phone) === phoneKey(data.phone);
      push("conflict", `Même ${samePhone ? "téléphone" : "e-mail"} que ${fullName(other.data)}`);
    } else push("new", notice);
  }
  plan.completions = known.filter((p) => Object.keys(p.added).length > 0).map((p) => ({ id: p.id!, data: p.added }));
  return plan;
}
