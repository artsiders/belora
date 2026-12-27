import { z } from "zod";

export const cartItemsSchema = z
  .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
  .min(1, "Votre panier est vide.")
  .max(50, "Votre panier contient trop de produits différents.")
  .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "Panier invalide.");

export const createOrderSchema = z.object({
  venueId: z.string().min(1),
  items: cartItemsSchema,
  bookingId: z.string().min(1).nullable().default(null),
  clientName: z.string().trim().min(2, "Indiquez votre nom et prénom.").max(120),
  clientEmail: z.email("Adresse e-mail invalide.").or(z.literal("")).default(""),
  clientPhone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => /^\+?\d{9,15}$/.test(v.replace(/[\s.\-()]/g, "")), "Numéro de téléphone invalide."),
  note: z.string().trim().max(300, "Message : 300 caractères maximum").default(""),
  source: z.enum(["marketplace", "direct"]).default("marketplace"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

const reason = z.string().trim().max(300, "Motif : 300 caractères maximum").optional();

export const orderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("ready") }),
  z.object({ action: z.literal("extend") }),
  z.object({ action: z.literal("cancel"), reason }),
]);

export type OrderAction = z.infer<typeof orderActionSchema>;

export const cancelOrderSchema = z.object({ reason });

export const moderateProductSchema = z
  .object({ status: z.enum(["APPROVED", "REJECTED"]), note: z.string().trim().max(300).default("") })
  .refine((v) => v.status === "APPROVED" || v.note.length >= 5, {
    message: "Expliquez au salon ce qu'il doit corriger.",
    path: ["note"],
  });

export const venueShopAdminSchema = z
  .object({ shopBlocked: z.boolean(), shopCommissionRate: z.number().min(0).max(0.5, "Le taux ne peut pas dépasser 50 %").nullable() })
  .partial();
