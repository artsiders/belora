import { z } from "zod";
import { ACTIVITY_ICON_IDS } from "@/modules/activities/icons";
import { VAT_RATES } from "@/modules/activities/vat";

export const vatRateSchema = z.union(VAT_RATES.map((r) => z.literal(r)) as [z.ZodLiteral<2000>, z.ZodLiteral<1000>, z.ZodLiteral<550>, z.ZodLiteral<210>, z.ZodLiteral<0>], "Taux de TVA invalide.");

export const activitySchema = z.object({
  name: z.string().trim().min(2, "Indiquez le nom du métier.").max(60, "60 caractères maximum."),
  icon: z.enum(ACTIVITY_ICON_IDS, "Icône inconnue.").nullable().optional(),
  isActive: z.boolean(),
  order: z.number({ error: "Indiquez une position." }).int().min(0).max(999, "999 maximum."),
  vatRateBps: vatRateSchema,
  commissionRate: z.number({ error: "Indiquez un taux." }).min(0).max(0.5, "50 % maximum.").nullable(),
  shopAllowed: z.boolean(),
  clientNotes: z.boolean(),
  requiresApproval: z.boolean(),
  isHealth: z.boolean().default(false),
});

export const healthSwitchSchema = z.object({ enabled: z.boolean() });

export type ActivityInput = z.infer<typeof activitySchema>;
