import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { getAdminContext } from "@/modules/admin/admin.service";
import { legalSettingsSchema } from "@/modules/legal/legal";
import { getLegalData, LEGAL_TAG, updateLegalSettings } from "@/modules/legal/legal.service";

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  try {
    return NextResponse.json(await getLegalData());
  } catch (err) {
    console.error("GET /api/admin/legal error:", err);
    return errorResponse(null, "Impossible de charger les pages légales.", 500);
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, legalSettingsSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const data = await updateLegalSettings(parsed.data);
    revalidateTag(LEGAL_TAG, { expire: 0 });
    return NextResponse.json(data);
  } catch (err) {
    console.error("PATCH /api/admin/legal error:", err);
    return errorResponse(null, "Impossible d'enregistrer les pages légales.", 500);
  }
}
