import { NextResponse } from "next/server";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { createProduct, listProducts } from "@/modules/pro/products.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { productSchema } from "@/lib/validations/checkout.schema";

export async function GET(request: Request) {
  const ctx = await getProVenueContext(request, ["SHOP", "CHECKOUT"]);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const activeOnly = new URL(request.url).searchParams.get("active") === "1";
  return NextResponse.json({ products: await listProducts(ctx.venueId, { activeOnly }) });
}

export async function POST(request: Request) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Produit invalide." }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: await createProduct(ctx.venueId, parsed.data, ctx.userId) }, { status: 201 });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'ajouter le produit.");
  }
}
