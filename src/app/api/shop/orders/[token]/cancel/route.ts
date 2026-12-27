import { NextResponse } from "next/server";
import { parseBody } from "@/lib/api-route";
import { cancelOrderSchema } from "@/lib/validations/shop.schema";
import { shopErrorResponse } from "@/modules/shop/http";
import { cancelByCustomer } from "@/modules/shop/orders.service";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const parsed = await parseBody(request, cancelOrderSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await cancelByCustomer((await params).token, parsed.data.reason);
    return NextResponse.json({ success: true });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'annuler votre commande.");
  }
}
