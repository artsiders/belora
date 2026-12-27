import { z } from "zod";
import { parseLenient } from "@/modules/shop/settings";

/** Accueil et menu — module pur, partagé par le serveur et l'administration. */

export const HOME_SECTIONS = {
  activities: { label: "Filtre des métiers", title: "" },
  venues: { label: "Salons", title: "Disponibles prochainement" },
  philosophy: { label: "Philosophie", title: "Prendre soin de soi," },
  marquee: { label: "Ruban défilant", title: "" },
  products: { label: "Produits", title: "Les produits des salons" },
  simplicity: { label: "En toute simplicité", title: "Votre rendez-vous beauté" },
  experience: { label: "L'expérience", title: "Plus qu'un rendez-vous," },
  team: { label: "Artisans", title: "Rencontrez les artisans," },
  gallery: { label: "Galerie", title: "Le geste en image," },
  steps: { label: "Comment ça marche", title: "Comment ça marche" },
  cities: { label: "Villes", title: "Trouver un salon" },
  pro: { label: "Bandeau professionnels", title: "Vous tenez un salon ?" },
} as const;

/** Masquée au départ : elle redit « En toute simplicité ». */
const HIDDEN_BY_DEFAULT: string[] = ["steps"];

export type HomeSectionId = keyof typeof HOME_SECTIONS;
export const HOME_SECTION_IDS = Object.keys(HOME_SECTIONS) as HomeSectionId[];

const sectionSchema = z.object({
  id: z.enum(HOME_SECTION_IDS as [HomeSectionId, ...HomeSectionId[]]),
  enabled: z.boolean(),
  /** Vide : titre d'origine. */
  title: z.string().trim().max(60, "Titre : 60 caractères maximum"),
});

const stepSchema = z.object({
  title: z.string().trim().min(2, "Donnez un titre à chaque étape").max(50, "Étape : 50 caractères maximum"),
  text: z.string().trim().max(160, "Étape : 160 caractères maximum"),
});

const accent = z.string().trim().max(60, "Fin du titre : 60 caractères maximum");
const text = z.string().trim().max(400, "Texte : 400 caractères maximum");
const items = z.array(stepSchema).max(3, "3 points maximum");
const defaultSections = () => HOME_SECTION_IDS.map((id) => ({ id, enabled: !HIDDEN_BY_DEFAULT.includes(id), title: "" }));

export const homeSettingsSchema = z.object({
  heroTitle: z.string().trim().min(3, "Le titre est obligatoire").max(80, "Titre : 80 caractères maximum").default("Prenez soin de vous, près de chez vous"),
  productSearch: z.boolean().default(true),
  menuActivities: z.number().int().min(0).max(10, "10 métiers maximum").default(6),
  venueCount: z.number().int().min(2, "2 salons minimum").max(12, "12 salons maximum").default(8),
  productCount: z.number().int().min(2, "2 produits minimum").max(20, "20 produits maximum").default(10),
  sections: z.array(sectionSchema).default(defaultSections),
  philosophy: z.object({ accent, text }).default({
    accent: "c'est déjà être beau.",
    text: "Chez Prestalinea, nous croyons que la beauté commence par le bien-être. Découvrez et réservez des salons, instituts et professionnels indépendants, près de chez vous.",
  }),
  marquee: z
    .array(z.string().trim().min(2).max(50))
    .max(12, "12 textes maximum")
    .default(["L'art du geste juste", "Salons et ateliers indépendants", "Réservation en ligne 24h/24", "Produits choisis par les salons", "Écoute et exigence artisanale"]),
  simplicity: z.object({ accent, text, items }).default({
    accent: "en toute simplicité.",
    text: "Des salons et des professionnels près de chez vous. Réservez en ligne, venez l'esprit libre et repartez avec vos produits.",
    items: [
      { title: "Réservation en ligne", text: "24h/24 et 7j/7, sans appeler" },
      { title: "Avis de clients", text: "Laissés après un rendez-vous" },
      { title: "Produits au salon", text: "Réservés en ligne, réglés sur place" },
    ],
  }),
  experience: z.object({ accent, text, items }).default({
    accent: "l'expérience sanctuaire.",
    text: "Des ateliers indépendants où le soin est un art et votre tranquillité une priorité.",
    items: [
      { title: "Des lieux qui ont une âme", text: "Photos, équipe, horaires : vous savez où vous allez avant de réserver." },
      { title: "L'artisanat du geste", text: "Choisissez la personne, la prestation et le tarif qui vous conviennent." },
      { title: "Votre temps respecté", text: "Des créneaux tenus à jour par chaque salon, réservés en quelques clics." },
    ],
  }),
  team: z.object({ accent, text }).default({ accent: "passionnés du geste.", text: "Celles et ceux qui vous accueillent, dans leur salon." }),
  gallery: z.object({ accent, text }).default({ accent: "au cœur des ateliers.", text: "Des photos prises et choisies par les salons." }),
  cities: z.object({ accent }).default({ accent: "dans votre ville" }),
  steps: z
    .array(stepSchema)
    .max(4, "4 étapes maximum")
    .default([
      { title: "Choisissez", text: "Comparez les salons, leurs tarifs, leurs avis et leurs produits." },
      { title: "Réservez", text: "Prenez un créneau libre. Ajoutez un produit si vous le souhaitez." },
      { title: "Passez au salon", text: "Vous réglez sur place, et vos produits vous attendent." },
    ]),
  proText: z.string().trim().max(200, "Texte : 200 caractères maximum").default("Agenda, caisse, clients et boutique en ligne, au même endroit."),
  /** Agenda d'exemple de la page pro : « auto », « none » ou l'adresse d'un salon. */
  proDemo: z.string().trim().min(1).max(120).default("auto"),
});

export type HomeSettings = z.infer<typeof homeSettingsSchema>;

/** Lecture tolérante. Chaque section apparaît une seule fois ; une section ajoutée plus tard arrive en dernier. */
export function readHomeSettings(raw: unknown): HomeSettings {
  const settings = parseLenient(homeSettingsSchema, raw);
  const known = new Map(settings.sections.map((s) => [s.id, s]));
  for (const s of defaultSections()) if (!known.has(s.id)) known.set(s.id, s);
  return { ...settings, sections: [...known.values()] };
}
