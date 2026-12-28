import { NextResponse } from "next/server";
import { errorResponse, jsonError } from "@/lib/api-route";
import { getOwnedVenue } from "@/modules/pro/owner";
import { removeStaffMember } from "@/modules/pro/team.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { updateStaffMemberSettings } from "@/modules/pro/settings.service";
import { updateStaffScheduleSchema } from "@/lib/validations/settings.schema";

interface RouteParams {
  params: Promise<{ staffId: string }>;
}

/** Départ d'un collaborateur. Réservé au gérant : la personne perd aussi son accès. */
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const owned = await getOwnedVenue(request, "Seul le gérant de l'établissement peut retirer un collaborateur.");
    if ("error" in owned) return jsonError(owned.error!, owned.status!);
    await removeStaffMember(owned.venue.id, (await params).staffId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible de retirer ce collaborateur.");
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const venueContext = await getProVenueContext(request, "TEAM_HOURS");
    if ("error" in venueContext) {
      return NextResponse.json(
        { error: venueContext.error },
        { status: venueContext.status }
      );
    }

    const { staffId } = await params;
    const body = await request.json();
    const parsed = updateStaffScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données invalides" },
        { status: 400 }
      );
    }

    const updated = await updateStaffMemberSettings(
      venueContext.venueId,
      staffId,
      parsed.data
    );
    return NextResponse.json({ staffMember: updated });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de la mise à jour du planning collaborateur.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
