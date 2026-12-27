import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { getAdminContext } from "@/modules/admin/admin.service";
import { getAdminShopOverview, updatePlatformShopSettings } from "@/modules/shop/admin-shop.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { platformShopFormSchema } from "@/modules/shop/settings";

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  try {
    return NextResponse.json(await getAdminShopOverview());
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger la boutique.");
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const parsed = await parseBody(request, platformShopFormSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await updatePlatformShopSettings(parsed.data);
    return NextResponse.json(await getAdminShopOverview());
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'enregistrer les réglages.");
  }
}
