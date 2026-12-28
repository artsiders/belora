import { NextResponse } from "next/server";
import { StaffPermission } from "@prisma/client";
import { z } from "zod";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { getOwnedVenue } from "@/modules/pro/owner";
import { updateStaffAccess } from "@/modules/pro/staff-account";

const accessSchema = z.object({
  permissions: z.array(z.enum(StaffPermission)).max(20),
  email: z.email("Adresse e-mail invalide.").max(200).optional(),
  resend: z.boolean().optional(),
});

/** Accès d'un collaborateur, et invitation à créer son compte. Réservé au gérant. */
export async function PUT(request: Request, { params }: { params: Promise<{ staffId: string }> }) {
  try {
    const owned = await getOwnedVenue(request, "Seul le gérant de l'établissement peut choisir les accès.");
    if ("error" in owned) return jsonError(owned.error!, owned.status!);
    const body = await parseBody(request, accessSchema);
    if ("response" in body) return body.response;
    return NextResponse.json(await updateStaffAccess(owned.venue.id, (await params).staffId, body.data));
  } catch (err) {
    return errorResponse(err, "Impossible d'enregistrer ces accès.");
  }
}
