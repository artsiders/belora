import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { listVenueOrders, type OrderFilter } from "@/modules/shop/orders.service";

const FILTERS: OrderFilter[] = ["todo", "ready", "collected", "closed", "open"];

export async function GET(request: Request) {
  const ctx = await getProVenueContext(request, ["SHOP", "CHECKOUT"]);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const params = new URL(request.url).searchParams;
  const filter = FILTERS.find((f) => f === params.get("filter")) ?? "todo";
  try {
    return NextResponse.json(await listVenueOrders(ctx.venueId, filter, params.get("q")?.slice(0, 80)));
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger les commandes.");
  }
}
