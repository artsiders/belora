import { z } from "zod";

const text = z.string().trim().max(80).optional().catch(undefined).transform((v) => v || undefined);

/** Filtres de la recherche, lus dans l'adresse : une valeur invalide est ignorée. */
export const venueSearchSchema = z.object({
  category: text.transform((v) => (v === "all" ? undefined : v?.toLowerCase())),
  location: text,
  q: text,
  date: z.iso.date().optional().catch(undefined),
  shop: z.literal("1").optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).catch(1),
});

export type VenueSearchQuery = z.infer<typeof venueSearchSchema>;
