import { NextResponse } from "next/server";
import { errorResponse, jsonError } from "@/lib/api-route";
import { getOwnedVenue } from "@/modules/pro/owner";
import { startPayoutSetup } from "@/modules/pro/payouts.service";

/** Ouvre le dossier de versement du salon (identité et compte bancaire, chez le prestataire de paiement). */
export async function POST(request: Request) {
  try {
    const owned = await getOwnedVenue(request, "Seul le gérant de l'établissement peut relier un compte bancaire.");
    if ("error" in owned) return jsonError(owned.error!, owned.status!);
    return NextResponse.json(await startPayoutSetup(owned.venue));
  } catch (err) {
    return errorResponse(err, "Impossible d'ouvrir le dossier de versement. Veuillez réessayer.");
  }
}
