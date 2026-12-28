import { z } from "zod";
import { MAX_IMPORT_ROWS, MAX_NOTES } from "@/modules/pro/client-import/columns";

const text = z.string().max(200).optional();

const recordSchema = z.object({
  line: z.number().int().positive(),
  firstName: text,
  lastName: text,
  fullName: text,
  reversedName: text,
  phone: text,
  otherPhone: text,
  email: text,
  notes: z.string().max(MAX_NOTES).optional(),
  visits: text,
  spent: text,
  lastVisit: text,
});

export const clientImportCheckSchema = z.object({
  records: z
    .array(recordSchema)
    .min(1, "Ce fichier ne contient aucune ligne à importer.")
    .max(MAX_IMPORT_ROWS, `${MAX_IMPORT_ROWS.toLocaleString("fr-FR")} lignes maximum par fichier.`),
});

export const clientImportSchema = clientImportCheckSchema.extend({
  completeExisting: z.boolean(),
  /** Lignes aux coordonnées déjà connues sous un autre nom, que le salon veut quand même créer. */
  acceptedLines: z.array(z.number().int().positive()).max(MAX_IMPORT_ROWS),
});

export type ClientImportInput = z.infer<typeof clientImportSchema>;
