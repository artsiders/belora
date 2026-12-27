import { z } from "zod";

/** Ce qui manque après l'inscription courte pour mettre le salon en ligne. */
export const completeVenueSchema = z.object({
  activityId: z.string().min(1, "Choisissez votre métier").max(40),
  firstName: z.string().trim().min(2, "Indiquez votre prénom").max(60),
  lastName: z.string().trim().min(2, "Indiquez votre nom").max(60),
  phone: z.string().trim().max(30).refine((v) => v.replace(/\D/g, "").length >= 9, "Téléphone invalide"),
  address: z.string().trim().min(5, "Indiquez l'adresse du salon").max(160),
  postalCode: z.string().trim().regex(/^\d{5}$/, "5 chiffres attendus"),
  city: z.string().trim().min(2, "Indiquez la ville").max(80),
});

export type CompleteVenueInput = z.infer<typeof completeVenueSchema>;
