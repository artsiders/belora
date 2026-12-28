import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { MONTH_PATTERN } from "@/modules/stats/period";
import { getVenueStats } from "@/modules/stats/stats.service";

export async function GET(request: Request) {
  const ctx = await getProVenueContext(request, "STATS");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const month = new URL(request.url).searchParams.get("month");
  if (month && !MONTH_PATTERN.test(month)) return jsonError("Ce mois n'est pas valide.", 400);
  try {
    return NextResponse.json(await getVenueStats(ctx.venueId, month));
  } catch (err) {
    console.error("[pro/stats]", err);
    return jsonError("Impossible de charger les statistiques.", 500);
  }
}
