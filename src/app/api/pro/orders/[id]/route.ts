import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { orderActionSchema } from "@/lib/validations/shop.schema";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { applyVenueAction } from "@/modules/shop/orders.service";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const parsed = await parseBody(request, orderActionSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await applyVenueAction(ctx.venueId, (await params).id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de mettre à jour la commande.");
  }
}
