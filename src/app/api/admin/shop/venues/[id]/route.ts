import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { venueShopAdminSchema } from "@/lib/validations/shop.schema";
import { getAdminContext } from "@/modules/admin/admin.service";
import { updateVenueShopAdmin } from "@/modules/shop/admin-shop.service";
import { shopErrorResponse } from "@/modules/shop/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, venueShopAdminSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await updateVenueShopAdmin((await params).id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de modifier cette boutique.");
  }
}
