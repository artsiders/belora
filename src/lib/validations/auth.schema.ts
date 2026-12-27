import { z } from "zod";

/** Règles de mot de passe communes (inscription, réinitialisation, invitation). */
export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit comporter au moins 8 caractères")
  .max(128, "Le mot de passe est trop long")
  .regex(/[A-Z]/, "Le mot de passe doit contenir au moins une lettre majuscule")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre");

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Veuillez saisir une adresse e-mail valide"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20, "Lien invalide"),
  password: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(20, "Lien invalide"),
});
