import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { shopErrorResponse } from "@/modules/shop/http";
import { getOrderByToken } from "@/modules/shop/orders.service";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const order = await getOrderByToken((await params).token);
    return order ? NextResponse.json({ order }) : jsonError("Commande introuvable.", 404);
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger votre commande.");
  }
}
