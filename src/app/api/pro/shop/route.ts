import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { venueShopFormSchema } from "@/modules/shop/settings";
import { getProShopOverview, updateVenueShopSettings } from "@/modules/shop/shop.service";

export async function GET(request: Request) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  try {
    return NextResponse.json({ shop: await getProShopOverview(ctx.venueId) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger la boutique.");
  }
}

export async function PATCH(request: Request) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const parsed = await parseBody(request, venueShopFormSchema);
  if ("response" in parsed) return parsed.response;
  try {
    return NextResponse.json({ shop: await updateVenueShopSettings(ctx.venueId, parsed.data) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'enregistrer les réglages de la boutique.");
  }
}
