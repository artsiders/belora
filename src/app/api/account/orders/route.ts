import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getAccountUserContext } from "@/modules/account/account.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { listCustomerOrders } from "@/modules/shop/orders.service";

export async function GET(request: Request) {
  const ctx = await getAccountUserContext(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  try {
    return NextResponse.json({ orders: await listCustomerOrders(ctx.user.id) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger vos commandes.");
  }
}
