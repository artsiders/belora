import { NextResponse } from "next/server";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { deleteProduct, ProductNotFoundError, updateProduct } from "@/modules/pro/products.service";
import { productPatchSchema } from "@/lib/validations/checkout.schema";

type Ctx = { params: Promise<{ id: string }> };

function handleError(err: unknown) {
  if (err instanceof ProductNotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
  return NextResponse.json({ error: "Impossible de mettre à jour le produit." }, { status: 500 });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const parsed = productPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Produit invalide." }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: await updateProduct(ctx.venueId, (await params).id, parsed.data) });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const ctx = await getProVenueContext(request);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  try {
    return NextResponse.json({ result: await deleteProduct(ctx.venueId, (await params).id) });
  } catch (err) {
    return handleError(err);
  }
}
