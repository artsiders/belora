import { NextResponse } from "next/server";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { completeVenueSchema } from "@/lib/validations/onboarding.schema";
import { completeVenueProfile } from "@/modules/pro/onboarding.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";

export async function POST(request: Request) {
  const context = await getProVenueContext(request, "MANAGER");
  if ("error" in context) return jsonError(context.error, context.status);
  const parsed = await parseBody(request, completeVenueSchema);
  if ("response" in parsed) return parsed.response;
  try {
    return NextResponse.json(await completeVenueProfile(context.venueId, context.userId, parsed.data));
  } catch (err) {
    if (err instanceof Error && "status" in err) return errorResponse(err, "Impossible de compléter la fiche.");
    console.error("POST /api/pro/onboarding error:", err);
    return jsonError("Impossible de compléter la fiche. Veuillez réessayer.", 500);
  }
}
