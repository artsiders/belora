import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { moderateProductSchema } from "@/lib/validations/shop.schema";
import { getAdminContext } from "@/modules/admin/admin.service";
import { moderateProduct } from "@/modules/shop/admin-shop.service";
import { shopErrorResponse } from "@/modules/shop/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, moderateProductSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await moderateProduct((await params).id, parsed.data.status, parsed.data.note);
    return NextResponse.json({ success: true });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'enregistrer la décision.");
  }
}
