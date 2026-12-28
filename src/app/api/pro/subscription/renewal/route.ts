import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { setSubscriptionRenewal, simulateRenewalPayment } from "@/modules/billing/subscription.service";
import { getOwnedVenue } from "@/modules/pro/owner";

const schema = z.object({ action: z.enum(["stop", "resume", "simulate-refused", "simulate-accepted"]) });

/** Arrêt ou reprise de l'abonnement ; en mode simulé, résultat du prochain prélèvement. */
export async function POST(request: Request) {
  try {
    const owned = await getOwnedVenue(request, "Seul le gérant de l'établissement peut modifier l'abonnement.");
    if ("error" in owned) return jsonError(owned.error!, owned.status!);
    const parsed = await parseBody(request, schema);
    if ("response" in parsed) return parsed.response;
    const { action } = parsed.data;
    if (action === "stop" || action === "resume") await setSubscriptionRenewal(owned.venue.id, action === "resume");
    else await simulateRenewalPayment(owned.venue.id, action === "simulate-refused" ? "refused" : "accepted");
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible de modifier l'abonnement. Veuillez réessayer.");
  }
}
