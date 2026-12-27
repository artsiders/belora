import { z } from "zod";

const text = z.string().trim().max(80).optional().catch(undefined);
const euros = z.coerce.number().int().min(0).max(10_000).optional().catch(undefined);

/** Filtres de la page Produits. Une valeur invalide dans l'adresse est ignorée. */
export const marketplaceQuerySchema = z.object({
  q: text,
  category: text,
  city: text,
  min: euros,
  max: euros,
  sort: z.enum(["selection", "price-asc", "price-desc", "new"]).catch("selection"),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});

export type MarketplaceQuery = z.infer<typeof marketplaceQuerySchema>;
