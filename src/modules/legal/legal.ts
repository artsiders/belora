import { z } from "zod";
import { parseLenient } from "@/modules/shop/settings";
import { DEFAULT_NOTICE, DEFAULT_PRIVACY, DEFAULT_TERMS } from "./defaults";

/** Pages légales — module pur, partagé par le serveur et l'administration. */

export const LEGAL_DOCUMENTS = {
  notice: { title: "Mentions légales", path: "/legal-notice", text: DEFAULT_NOTICE },
  terms: { title: "Conditions générales d'utilisation", path: "/terms", text: DEFAULT_TERMS },
  privacy: { title: "Politique de confidentialité", path: "/privacy", text: DEFAULT_PRIVACY },
} as const;
export type LegalDocumentId = keyof typeof LEGAL_DOCUMENTS;
export const LEGAL_DOCUMENT_IDS = Object.keys(LEGAL_DOCUMENTS) as LegalDocumentId[];

/** Champs de la société. « required » : exigé dans les mentions légales. */
export const LEGAL_FIELDS = {
  societe: { label: "Nom de la société", required: true },
  forme: { label: "Forme juridique", required: true },
  capital: { label: "Capital social", required: false },
  adresse: { label: "Siège social", required: true },
  immatriculation: { label: "Immatriculation (RCS ou SIREN)", required: true },
  tva: { label: "TVA intracommunautaire", required: false },
  directeur: { label: "Responsable de publication", required: true },
  email: { label: "E-mail de contact", required: true },
  telephone: { label: "Téléphone", required: true },
  hebergeur: { label: "Nom de l'hébergeur", required: true },
  adresse_hebergeur: { label: "Adresse de l'hébergeur", required: true },
  telephone_hebergeur: { label: "Téléphone de l'hébergeur", required: true },
  mediateur: { label: "Médiateur de la consommation", required: true },
  contact_mediateur: { label: "Site ou adresse du médiateur", required: true },
} as const;
export type LegalField = keyof typeof LEGAL_FIELDS;
export const LEGAL_FIELD_IDS = Object.keys(LEGAL_FIELDS) as LegalField[];

const line = z.string().trim().max(200, "200 caractères maximum").default("");
const document = z.string().trim().max(40_000, "Texte : 40 000 caractères maximum").default("");

export const legalSettingsSchema = z.object({
  ...(Object.fromEntries(LEGAL_FIELD_IDS.map((k) => [k, line])) as Record<LegalField, typeof line>),
  email: z.union([z.literal(""), z.string().trim().max(200).email("E-mail invalide")]).default(""),
  /** Vide : texte de départ. */
  notice: document,
  terms: document,
  privacy: document,
});
export type LegalSettings = z.infer<typeof legalSettingsSchema>;

export const readLegalSettings = (raw: unknown): LegalSettings => parseLenient(legalSettingsSchema, raw);

export const missingLegalFields = (settings: LegalSettings): string[] =>
  LEGAL_FIELD_IDS.filter((k) => LEGAL_FIELDS[k].required && !settings[k]).map((k) => LEGAL_FIELDS[k].label);

export type LegalBlock = { type: "heading" | "text"; text: string } | { type: "list"; items: string[] };

/** Le nom et l'e-mail ont une valeur de repli : sans eux, on ne saurait pas à qui écrire. */
const FALLBACK: Partial<Record<LegalField, string>> = { societe: "Prestalinea", email: "contact@prestalinea.com" };

/** Texte prêt à afficher. Les lignes incomplètes, puis les titres sans contenu, disparaissent. */
export function legalBlocks(id: LegalDocumentId, settings: LegalSettings): LegalBlock[] {
  const blocks: LegalBlock[] = [];
  for (const rawLine of (settings[id] || LEGAL_DOCUMENTS[id].text).split("\n")) {
    let isIncomplete = false;
    const text = rawLine
      .trim()
      .replace(/\{([a-z_]+)\}/g, (token, key: string) => {
        if (!(key in LEGAL_FIELDS)) return token;
        const value = settings[key as LegalField] || FALLBACK[key as LegalField];
        if (!value) isIncomplete = true;
        return value ?? "";
      });
    if (!text || isIncomplete) continue;
    const last = blocks.at(-1);
    if (text.startsWith("## ")) blocks.push({ type: "heading", text: text.slice(3) });
    else if (text.startsWith("- ")) {
      if (last?.type === "list") last.items.push(text.slice(2));
      else blocks.push({ type: "list", items: [text.slice(2)] });
    } else blocks.push({ type: "text", text });
  }
  return blocks.filter((b, i) => b.type !== "heading" || (blocks[i + 1] && blocks[i + 1].type !== "heading"));
}
