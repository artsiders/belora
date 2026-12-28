import { NextResponse } from "next/server";
import { errorResponse, jsonError } from "@/lib/api-route";
import { getOwnedVenue } from "@/modules/pro/owner";
import { restoreStaffMember } from "@/modules/pro/team.service";

/** Retour d'un ancien collaborateur dans l'équipe. */
export async function POST(request: Request, { params }: { params: Promise<{ staffId: string }> }) {
  try {
    const owned = await getOwnedVenue(request, "Seul le gérant de l'établissement peut modifier l'équipe.");
    if ("error" in owned) return jsonError(owned.error!, owned.status!);
    await restoreStaffMember(owned.venue.id, (await params).staffId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible de réintégrer ce collaborateur.");
  }
}
