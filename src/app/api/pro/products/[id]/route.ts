import { NextResponse } from "next/server";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { shopErrorResponse } from "@/modules/shop/http";
import { deleteProduct, updateProduct } from "@/modules/pro/products.service";
import { productPatchSchema } from "@/lib/validations/checkout.schema";

type Ctx = { params: Promise<{ id: string }> };

const handleError = (err: unknown) => shopErrorResponse(err, "Impossible de mettre à jour le produit.");

export async function PATCH(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const parsed = productPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Produit invalide." }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: await updateProduct(ctx.venueId, (await params).id, parsed.data, ctx.userId) });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request, "SHOP");
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  try {
    return NextResponse.json({ result: await deleteProduct(ctx.venueId, (await params).id) });
  } catch (err) {
    return handleError(err);
  }
}
