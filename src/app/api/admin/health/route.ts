import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { healthSwitchSchema } from "@/lib/validations/activity.schema";
import { setHealthEnabled } from "@/modules/activities/activity.service";
import { activityErrorResponse } from "@/modules/activities/http";
import { HOME_TAG } from "@/modules/home/home.cache";
import { getAdminContext } from "@/modules/admin/admin.service";

/** Ouvre ou ferme les cabinets de santé au public. */
export async function PATCH(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, healthSwitchSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await setHealthEnabled(parsed.data.enabled);
    revalidateTag(HOME_TAG, { expire: 0 });
    return NextResponse.json({ enabled: parsed.data.enabled });
  } catch (err) {
    return activityErrorResponse(err, "Impossible de modifier l'ouverture des cabinets de santé.");
  }
}
