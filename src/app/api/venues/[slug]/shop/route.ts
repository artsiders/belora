import { NextResponse } from "next/server";
import { shopErrorResponse } from "@/modules/shop/http";
import { getPublicShop } from "@/modules/shop/shop.service";

/** `shop: null` signifie que la boutique est fermée : ce n'est pas une erreur. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    return NextResponse.json({ shop: await getPublicShop((await params).slug) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger la boutique.");
  }
}
