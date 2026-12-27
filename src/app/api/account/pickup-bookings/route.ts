import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getAccountUserContext } from "@/modules/account/account.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { listPickupBookings } from "@/modules/shop/orders.service";

/** Rendez-vous à venir dans un salon, pour y retirer une commande. */
export async function GET(request: Request) {
  const ctx = await getAccountUserContext(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const shopVenueId = new URL(request.url).searchParams.get("shop");
  if (!shopVenueId) return jsonError("Établissement manquant.", 400);
  try {
    return NextResponse.json({ bookings: await listPickupBookings(shopVenueId, ctx.user.id) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger vos rendez-vous.");
  }
}
