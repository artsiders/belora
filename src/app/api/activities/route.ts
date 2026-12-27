import { connection, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-route";
import { listPublicActivities } from "@/modules/activities/activity.service";

/** Métiers proposés à l'inscription et dans la recherche. */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ activities: await listPublicActivities() });
  } catch (err) {
    console.error("GET /api/activities error:", err);
    return errorResponse(null, "Impossible de charger les métiers.", 500);
  }
}
