import { z } from "zod";

/** Métiers de santé : règles et vocabulaire. Module pur, utilisable côté client. */

/** Réglages qu'un métier de santé impose, quoi que contienne le formulaire. */
export const HEALTH_ACTIVITY_RULES = { shopAllowed: false, clientNotes: false, requiresApproval: true, commissionRate: 0 } as const;

const SALON_WORDS = {
  venue: "salon", theVenue: "le salon", atVenue: "au salon", ofVenue: "du salon", thisVenue: "ce salon", venues: "salons",
  client: "client", clients: "clients", service: "prestation", services: "prestations",
};
export type VenueWords = typeof SALON_WORDS;
const HEALTH_WORDS: VenueWords = {
  venue: "cabinet", theVenue: "le cabinet", atVenue: "au cabinet", ofVenue: "du cabinet", thisVenue: "ce cabinet", venues: "cabinets",
  client: "patient", clients: "patients", service: "consultation", services: "consultations",
};
export const venueWords = (isHealth?: boolean): VenueWords => (isHealth ? HEALTH_WORDS : SALON_WORDS);
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const HEALTH_SECTORS = {
  SECTOR_1: "Conventionné secteur 1",
  SECTOR_2: "Conventionné secteur 2",
  SECTOR_2_OPTAM: "Conventionné secteur 2, avec OPTAM",
  NOT_COVERED: "Non conventionné",
} as const;
export type HealthSector = keyof typeof HEALTH_SECTORS;

export const VISIT_TYPES = { FIRST: "Première visite", FOLLOW_UP: "Suivi" } as const;
export type VisitType = keyof typeof VISIT_TYPES;
export const visitTypeLabel = (v?: string | null) => (v && v in VISIT_TYPES ? VISIT_TYPES[v as VisitType] : undefined);

/** Fiche d'un cabinet. Aucune donnée de patient. */
export const healthDetailsSchema = z.object({
  specialty: z.string().trim().max(80, "80 caractères maximum."),
  rpps: z.string().trim().regex(/^(\d{11})?$/, "Numéro RPPS : 11 chiffres attendus."),
  sector: z.enum(Object.keys(HEALTH_SECTORS) as [HealthSector, ...HealthSector[]]).nullable(),
  vitaleCard: z.boolean(),
  languages: z.string().trim().max(120, "120 caractères maximum."),
  access: z.string().trim().max(300, "300 caractères maximum."),
});
export type HealthDetails = z.infer<typeof healthDetailsSchema>;

export const EMPTY_HEALTH_DETAILS: HealthDetails = { specialty: "", rpps: "", sector: null, vitaleCard: false, languages: "", access: "" };

export function readHealthDetails(raw: unknown): HealthDetails {
  const parsed = healthDetailsSchema.safeParse({ ...EMPTY_HEALTH_DETAILS, ...(raw && typeof raw === "object" ? raw : {}) });
  return parsed.success ? parsed.data : EMPTY_HEALTH_DETAILS;
}
