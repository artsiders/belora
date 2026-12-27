import { z } from "zod";

/**
 * Réglages de la boutique — module pur, partagé par le serveur et les formulaires.
 *
 * Trois niveaux, du plus général au plus précis :
 *  1. les valeurs par défaut ci-dessous ;
 *  2. les règles de la plateforme (admin), qui peut aussi verrouiller un réglage ;
 *  3. les choix du salon, conservés seulement s'ils diffèrent.
 *
 * Ajouter un réglage : une ligne dans le schéma, un champ dans l'interface. Aucune migration.
 */

export const venueShopSettingsSchema = z.object({
  // Ouverture
  enabled: z.boolean().default(false),
  title: z.string().trim().max(60, "Titre : 60 caractères maximum").default(""),
  intro: z.string().trim().max(300, "Présentation : 300 caractères maximum").default(""),

  // Retrait
  pickupWithBooking: z.boolean().default(true),
  pickupStandalone: z.boolean().default(true),
  prepHours: z.number().int().min(0).max(336, "Préparation : 14 jours maximum").default(24),
  holdDays: z.number().int().min(1, "Garde : 1 jour minimum").max(60, "Garde : 60 jours maximum").default(7),
  pickupInstructions: z.string().trim().max(300, "Consignes : 300 caractères maximum").default(""),
  bookingDiscountPercent: z.number().int().min(0).max(50, "Remise : 50 % maximum").default(0),

  // Commandes
  autoAccept: z.boolean().default(true),
  requireAccount: z.boolean().default(false),
  allowNote: z.boolean().default(false),
  customerCanCancel: z.boolean().default(true),
  onBookingCancelled: z.enum(["KEEP", "CANCEL"]).default("KEEP"),
  minOrderCents: z.number().int().min(0).max(100_000, "Minimum de commande : 1 000 € maximum").default(0),
  maxUnitsPerProduct: z.number().int().min(1, "1 unité minimum").max(99).default(5),
  maxUnitsPerOrder: z.number().int().min(1, "1 unité minimum").max(200).default(20),
  maxOpenOrdersPerCustomer: z.number().int().min(1, "1 commande minimum").max(20).default(3),

  // Stock
  stockDisplay: z.enum(["HIDDEN", "LOW", "EXACT"]).default("LOW"),
  soldOutDisplay: z.enum(["SHOW", "HIDE"]).default("SHOW"),
  safetyStock: z.number().int().min(0).max(100).default(0),

  // Mise en avant
  showOnVenuePage: z.boolean().default(true),
  venuePageCount: z.number().int().min(2).max(12).default(4),
  suggestInBooking: z.boolean().default(true),
  suggestionCount: z.number().int().min(1).max(6).default(3),

  // E-mails
  notifyVenue: z.boolean().default(true),
  notifyEmail: z.email("Adresse e-mail invalide").or(z.literal("")).default(""),
  emailOnConfirm: z.boolean().default(true),
  emailOnReady: z.boolean().default(true),
  emailExpiryReminder: z.boolean().default(true),
  reminderHoursBefore: z.number().int().min(2).max(168).default(24),
});

export type VenueShopSettings = z.infer<typeof venueShopSettingsSchema>;
export type VenueShopKey = keyof VenueShopSettings;
export const VENUE_SHOP_KEYS = Object.keys(venueShopSettingsSchema.shape) as VenueShopKey[];

/** Propres à chaque salon : ni valeur commune, ni verrou. */
export const VENUE_ONLY_KEYS: readonly VenueShopKey[] = ["enabled", "title", "intro", "pickupInstructions", "notifyEmail"];

const withPickupMode = <T extends z.ZodType<VenueShopSettings>>(schema: T) =>
  schema.refine((s) => s.pickupWithBooking || s.pickupStandalone, {
    message: "Choisissez au moins un mode de retrait.",
    path: ["pickupStandalone"],
  });

/** Formulaire du salon : toutes les valeurs effectives sont envoyées, seuls les écarts sont conservés. */
export const venueShopFormSchema = withPickupMode(venueShopSettingsSchema);

export const platformShopSettingsSchema = z.object({
  enabled: z.boolean().default(true),

  // Contrôle des produits
  moderation: z.enum(["NONE", "ALL"]).default("NONE"),
  requirePhoto: z.boolean().default(false),
  requireDescription: z.boolean().default(false),
  blockedTerms: z
    .array(z.string().trim().min(2).max(60))
    .max(200, "200 termes maximum")
    .default(["médicament", "ordonnance", "CBD", "cannabis", "complément alimentaire", "dispositif médical"]),
  categories: z
    .array(z.string().trim().min(2).max(40))
    .max(60, "60 rayons maximum")
    .default(["Shampoings", "Soins", "Coiffage", "Visage", "Corps", "Ongles", "Barbe", "Accessoires"]),
  maxImagesPerProduct: z.number().int().min(1).max(10).default(5),
  maxProductsPerVenue: z.number().int().min(1).max(10_000).nullable().default(null),

  // Commission
  commissionMode: z.enum(["DISABLED", "NEW_CLIENTS", "MARKETPLACE", "ALL"]).default("DISABLED"),
  commissionRate: z.number().min(0).max(0.5, "Le taux ne peut pas dépasser 50 %").default(0.05),
  commissionMinCents: z.number().int().min(0).default(0),
  commissionMaxCents: z.number().int().min(0).nullable().default(null),

  // Valeurs proposées aux salons, et réglages imposés
  venueDefaults: withPickupMode(venueShopSettingsSchema).prefault({}),
  lockedKeys: z.array(z.enum(VENUE_SHOP_KEYS as [VenueShopKey, ...VenueShopKey[]])).default([]),
});

export type PlatformShopSettings = z.infer<typeof platformShopSettingsSchema>;

export const platformShopFormSchema = platformShopSettingsSchema.refine(
  (s) => s.commissionMaxCents === null || s.commissionMaxCents >= s.commissionMinCents,
  { message: "Le plafond doit être supérieur ou égal au minimum.", path: ["commissionMaxCents"] }
);

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Lecture tolérante : une valeur enregistrée devenue invalide reprend la valeur par défaut, sans tout perdre. */
export function parseLenient<S extends z.ZodObject>(schema: S, raw: unknown, fallback: Record<string, unknown> = {}): z.infer<S> {
  const source = asRecord(raw);
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema.shape) as [string, z.ZodType][]) {
    const own = source[key] === undefined ? null : field.safeParse(source[key]);
    if (own?.success) out[key] = own.data;
    else out[key] = key in fallback ? fallback[key] : field.parse(undefined);
  }
  return out as z.infer<S>;
}

export function readPlatformShopSettings(raw: unknown): PlatformShopSettings {
  const base = parseLenient(platformShopSettingsSchema, { ...asRecord(raw), venueDefaults: undefined });
  return { ...base, venueDefaults: parseLenient(venueShopSettingsSchema, asRecord(raw).venueDefaults) };
}

export function isLocked(platform: PlatformShopSettings, key: VenueShopKey): boolean {
  return platform.lockedKeys.includes(key) && !VENUE_ONLY_KEYS.includes(key);
}

/** Réglages réellement appliqués à un salon. */
export function resolveVenueShopSettings(platform: PlatformShopSettings, venueRaw: unknown): VenueShopSettings {
  const own = { ...asRecord(venueRaw) };
  const base: Record<string, unknown> = { ...platform.venueDefaults };
  const initial = venueShopSettingsSchema.parse({});
  for (const key of VENUE_ONLY_KEYS) base[key] = initial[key];
  for (const key of VENUE_SHOP_KEYS) if (isLocked(platform, key)) delete own[key];
  return parseLenient(venueShopSettingsSchema, own, base);
}

/** Ne garde que les écarts : le salon suit ainsi les changements des valeurs par défaut qu'il n'a pas modifiées. */
export function toVenueOverrides(platform: PlatformShopSettings, form: VenueShopSettings): Partial<VenueShopSettings> {
  const base = resolveVenueShopSettings(platform, null);
  return Object.fromEntries(
    VENUE_SHOP_KEYS.filter((k) => !isLocked(platform, k) && form[k] !== base[k]).map((k) => [k, form[k]])
  ) as Partial<VenueShopSettings>;
}
