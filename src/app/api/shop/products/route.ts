import { NextResponse } from "next/server";
import { marketplaceQuerySchema } from "@/lib/validations/marketplace.schema";
import { shopErrorResponse } from "@/modules/shop/http";
import { listMarketplaceProducts } from "@/modules/shop/marketplace.service";

/** Produits de toutes les boutiques ouvertes. */
export async function GET(request: Request) {
  const query = marketplaceQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  try {
    return NextResponse.json(await listMarketplaceProducts(query), {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
    });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger les produits.");
  }
}
