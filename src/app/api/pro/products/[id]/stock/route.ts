import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { stockOperationSchema } from "@/lib/validations/checkout.schema";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { applyStockOperation, listMovements } from "@/modules/shop/stock.service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  return NextResponse.json({ movements: await listMovements(ctx.venueId, (await params).id) });
}

export async function POST(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const parsed = await parseBody(request, stockOperationSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    await applyStockOperation(ctx.venueId, id, parsed.data, ctx.userId);
    return NextResponse.json({ movements: await listMovements(ctx.venueId, id) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de modifier le stock.");
  }
}
