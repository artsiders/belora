import { NextResponse } from "next/server";
import { parseBody } from "@/lib/api-route";
import { createOrderSchema } from "@/lib/validations/shop.schema";
import { getAccountUserContext } from "@/modules/account/account.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { createOrder } from "@/modules/shop/orders.service";

export async function POST(request: Request) {
  const parsed = await parseBody(request, createOrderSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const account = await getAccountUserContext(request);
    const order = await createOrder(parsed.data, "user" in account ? account.user.id : null);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'enregistrer votre commande.");
  }
}
