import { z } from "zod";
import { vatRateSchema } from "./activity.schema";

export const checkoutItemSchema = z.object({
  title: z.string().min(1, "Le libellé de l'article est requis"),
  type: z.enum(["service", "product"]).default("service"),
  price: z.number().nonnegative("Le prix doit être positif ou nul"),
  quantity: z.number().int().positive("La quantité doit être supérieure à 0").default(1),
  staffId: z.string().optional(),
  serviceId: z.string().optional(),
  productId: z.string().optional(),
  /** Ligne d'une commande boutique remise au client : prix figé et stock déjà mis de côté. */
  orderLineId: z.string().optional(),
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

const vatRate = vatRateSchema;
const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} : ${max} caractères maximum`).nullable().transform((v) => v || null);

// Champs sans valeur par défaut : une mise à jour partielle n'écrase jamais un champ non envoyé
const productFields = {
  name: z.string().trim().min(2, "Le nom du produit est requis").max(120),
  brand: optionalText(80, "Marque"),
  category: optionalText(60, "Rayon"),
  priceCents: z.number().int().nonnegative("Le prix doit être positif ou nul").max(10_000_00),
  vatRateBps: vatRate,
  stock: z.number().int().min(0).max(100_000).nullable(),
  lowStockThreshold: z.number().int().min(0).max(1000),
  isActive: z.boolean(),
  description: optionalText(3000, "Description"),
  usageTips: optionalText(1500, "Conseils d'utilisation"),
  ingredients: optionalText(3000, "Composition"),
  size: optionalText(40, "Contenance"),
  manufacturer: optionalText(160, "Fabricant"),
  ean: z
    .string()
    .trim()
    .regex(/^(\d{8}|\d{12,14})?$/, "Le code-barres doit contenir 8, 12, 13 ou 14 chiffres.")
    .nullable()
    .transform((v) => v || null),
  images: z.array(z.string().max(40)).max(10),
  isOnline: z.boolean(),
  isFeatured: z.boolean(),
  maxPerOrder: z.number().int().min(1, "1 unité minimum").max(99).nullable(),
  order: z.number().int().min(0).max(9999),
};

export const productSchema = z.object({
  ...productFields,
  brand: productFields.brand.default(null),
  category: productFields.category.default(null),
  vatRateBps: vatRate.default(2000),
  stock: productFields.stock.default(null),
  lowStockThreshold: productFields.lowStockThreshold.default(3),
  isActive: z.boolean().default(true),
  description: productFields.description.default(null),
  usageTips: productFields.usageTips.default(null),
  ingredients: productFields.ingredients.default(null),
  size: productFields.size.default(null),
  manufacturer: productFields.manufacturer.default(null),
  ean: productFields.ean.default(null),
  images: productFields.images.default([]),
  isOnline: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  maxPerOrder: productFields.maxPerOrder.default(null),
  order: productFields.order.default(0),
});

export type ProductInput = z.infer<typeof productSchema>;

export const productPatchSchema = z.object(productFields).partial();

/** Opérations de stock manuelles. COUNT fixe la quantité comptée, les autres ajoutent ou retirent. */
export const stockOperationSchema = z
  .object({
    type: z.enum(["RECEIPT", "CABIN_USE", "LOSS", "RETURN", "COUNT"]),
    quantity: z.number().int("Quantité entière attendue").min(0).max(100_000),
    note: z.string().trim().max(200, "Note : 200 caractères maximum").optional(),
  })
  .refine((v) => v.type === "COUNT" || v.quantity > 0, { message: "Indiquez une quantité.", path: ["quantity"] });

export type StockOperationInput = z.infer<typeof stockOperationSchema>;
