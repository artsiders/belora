import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { getAdminContext } from "@/modules/admin/admin.service";
import { HOME_TAG } from "@/modules/home/home.cache";
import { getHomeSettings, updateHomeSettings } from "@/modules/home/home.service";
import { listProDemoVenues } from "@/modules/pro/pro-landing.service";
import { homeSettingsSchema } from "@/modules/home/settings";

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  try {
    return NextResponse.json({ settings: await getHomeSettings(), demoVenues: await listProDemoVenues() });
  } catch (err) {
    console.error("GET /api/admin/home error:", err);
    return errorResponse(null, "Impossible de charger les réglages de l'accueil.", 500);
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, homeSettingsSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const settings = await updateHomeSettings(parsed.data);
    revalidateTag(HOME_TAG, { expire: 0 });
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("PATCH /api/admin/home error:", err);
    return errorResponse(null, "Impossible d'enregistrer les réglages.", 500);
  }
}
