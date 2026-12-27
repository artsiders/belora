import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { activitySchema } from "@/lib/validations/activity.schema";
import { activityErrorResponse } from "@/modules/activities/http";
import { createActivity, listAdminActivities } from "@/modules/activities/activity.service";
import { getAdminContext } from "@/modules/admin/admin.service";

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  try {
    return NextResponse.json(await listAdminActivities());
  } catch (err) {
    return activityErrorResponse(err, "Impossible de charger les métiers.");
  }
}

export async function POST(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, activitySchema);
  if ("response" in parsed) return parsed.response;
  try {
    return NextResponse.json({ activity: await createActivity(parsed.data) }, { status: 201 });
  } catch (err) {
    return activityErrorResponse(err, "Impossible de créer le métier.");
  }
}
