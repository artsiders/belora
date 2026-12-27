import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getAdminContext } from "@/modules/admin/admin.service";
import { listProductsForReview } from "@/modules/shop/admin-shop.service";
import { shopErrorResponse } from "@/modules/shop/http";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if ("error" in admin) return jsonError(admin.error, admin.status);
  const status = STATUSES.find((s) => s === new URL(request.url).searchParams.get("status")) ?? "PENDING";
  try {
    return NextResponse.json({ products: await listProductsForReview(status) });
  } catch (err) {
    return shopErrorResponse(err, "Impossible de charger les produits.");
  }
}
