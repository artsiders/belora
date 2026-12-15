import { z } from "zod";

export const checkoutItemSchema = z.object({
  title: z.string().min(1, "Le libellé de l'article est requis"),
  type: z.enum(["service", "product"]).default("service"),
  price: z.number().nonnegative("Le prix doit être positif ou nul"),
  quantity: z.number().int().positive("La quantité doit être supérieure à 0").default(1),
  staffId: z.string().optional(),
  serviceId: z.string().optional(),
  productId: z.string().optional(),
});

export const createSaleTicketSchema = z.object({
  venueId: z.string().optional(),
  bookingId: z.string().optional().nullable(),
  clientId: z.string().optional().nullable(),
  clientName: z.string().min(2, "Le nom du client est requis"),
  items: z.array(checkoutItemSchema).min(1, "Le panier doit contenir au moins un article"),
  depositDeducted: z.number().nonnegative().default(0),
  discountPercent: z.number().min(0).max(100).default(0),
  paymentMethod: z.enum(["card", "cash", "mixed"]),
  cardAmount: z.number().nonnegative().optional(),
  cashAmount: z.number().nonnegative().optional(),
});

export type CreateSaleTicketInput = z.infer<typeof createSaleTicketSchema>;

export const dailyClosingSchema = z.object({
  venueId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date invalide (YYYY-MM-DD)").optional(),
  cashCounted: z.number().nonnegative("Le montant d'espèces comptées doit être positif ou nul"),
  startingFloat: z.number().nonnegative().default(150),
});

export type DailyClosingInput = z.infer<typeof dailyClosingSchema>;

export const productSchema = z.object({
  name: z.string().trim().min(2, "Le nom du produit est requis").max(120),
  brand: z.string().trim().max(80).optional().nullable(),
  category: z.string().trim().max(60).optional().nullable(),
  priceCents: z.number().int().nonnegative("Le prix doit être positif ou nul").max(10_000_00),
  vatRateBps: z.union([z.literal(2000), z.literal(1000), z.literal(550), z.literal(210)]).default(2000),
  stock: z.number().int().min(0).nullable().default(null),
  lowStockThreshold: z.number().int().min(0).max(1000).default(3),
  isActive: z.boolean().default(true),
});

export type ProductInput = z.infer<typeof productSchema>;

// Mise à jour partielle : aucun défaut, pour ne jamais écraser un champ non envoyé
export const productPatchSchema = z.object({
  name: productSchema.shape.name,
  brand: productSchema.shape.brand,
  category: productSchema.shape.category,
  priceCents: productSchema.shape.priceCents,
  vatRateBps: z.union([z.literal(2000), z.literal(1000), z.literal(550), z.literal(210)]),
  stock: z.number().int().min(0).nullable(),
  lowStockThreshold: z.number().int().min(0).max(1000),
  isActive: z.boolean(),
}).partial();
