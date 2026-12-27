import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { activitySchema } from "@/lib/validations/activity.schema";
import { deleteActivity, updateActivity } from "@/modules/activities/activity.service";
import { activityErrorResponse } from "@/modules/activities/http";
import { getAdminContext } from "@/modules/admin/admin.service";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, activitySchema);
  if ("response" in parsed) return parsed.response;
  try {
    return NextResponse.json({ activity: await updateActivity((await params).id, parsed.data) });
  } catch (err) {
    return activityErrorResponse(err, "Impossible d'enregistrer le métier.");
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  try {
    await deleteActivity((await params).id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return activityErrorResponse(err, "Impossible de supprimer le métier.");
  }
}
