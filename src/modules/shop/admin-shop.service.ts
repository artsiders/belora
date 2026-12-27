import type { Prisma, ProductModerationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { ShopError } from "./errors";
import { readPlatformShopSettings, resolveVenueShopSettings, type PlatformShopSettings } from "./settings";

export async function getAdminShopOverview() {
  const settings = readPlatformShopSettings((await getPlatformSettings()).shopSettings);
  const [venues, sales, openOrders, pendingProducts] = await Promise.all([
    db.venue.findMany({
      select: {
        id: true, name: true, slug: true, shopSettings: true, shopBlocked: true, shopCommissionRate: true,
        subscription: { select: { plan: { select: { includesShop: true, name: true } } } },
        _count: { select: { products: { where: { isActive: true, isOnline: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    // Montant réellement encaissé : quantités remises, au prix de la commande
    db.$queryRaw<{ venueId: string; orders: number; cents: number; commission: number }[]>`
      SELECT o."venueId", count(*)::int AS orders,
             coalesce(sum(o."commissionCents"), 0)::int AS commission,
             coalesce(sum((SELECT sum(l."unitPriceCents" * l."collectedQuantity") FROM product_order_lines l WHERE l."orderId" = o.id)), 0)::int AS cents
      FROM product_orders o WHERE o.status = 'COLLECTED' GROUP BY o."venueId"`,
    db.productOrder.count({ where: { status: { in: ["PENDING", "CONFIRMED", "READY"] } } }),
    db.product.count({ where: { isActive: true, isOnline: true, moderationStatus: "PENDING" } }),
  ]);
  const byVenue = new Map(sales.map((s) => [s.venueId, s]));
  return {
    settings,
    totals: {
      openShops: venues.filter((v) => !v.shopBlocked && resolveVenueShopSettings(settings, v.shopSettings).enabled).length,
      openOrders,
      pendingProducts,
      collectedOrders: sales.reduce((acc, s) => acc + s.orders, 0),
      salesCents: sales.reduce((acc, s) => acc + s.cents, 0),
      commissionCents: sales.reduce((acc, s) => acc + s.commission, 0),
    },
    venues: venues.map((v) => ({
      id: v.id,
      name: v.name,
      slug: v.slug,
      isEnabled: resolveVenueShopSettings(settings, v.shopSettings).enabled,
      isBlocked: v.shopBlocked,
      inPlan: v.subscription?.plan.includesShop ?? true,
      commissionRate: v.shopCommissionRate,
      onlineProducts: v._count.products,
      orders: byVenue.get(v.id)?.orders ?? 0,
      salesCents: byVenue.get(v.id)?.cents ?? 0,
      commissionCents: byVenue.get(v.id)?.commission ?? 0,
    })),
  };
}

export type AdminShopOverview = Awaited<ReturnType<typeof getAdminShopOverview>>;

export async function updatePlatformShopSettings(input: PlatformShopSettings) {
  const { id } = await getPlatformSettings();
  await db.platformSetting.update({ where: { id }, data: { shopSettings: input as unknown as Prisma.InputJsonObject } });
}

export async function updateVenueShopAdmin(venueId: string, data: { shopBlocked?: boolean; shopCommissionRate?: number | null }) {
  const { count } = await db.venue.updateMany({ where: { id: venueId }, data });
  if (count === 0) throw new ShopError("Établissement introuvable.", 404);
}

export async function listProductsForReview(status: ProductModerationStatus) {
  const rows = await db.product.findMany({
    where: { isActive: true, isOnline: true, moderationStatus: status },
    include: { venue: { select: { name: true, slug: true } } },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return rows.map((p) => ({
    id: p.id, name: p.name, brand: p.brand, category: p.category, size: p.size, priceCents: p.priceCents,
    description: p.description, usageTips: p.usageTips, ingredients: p.ingredients, images: p.images,
    moderationStatus: p.moderationStatus, moderationNote: p.moderationNote, venue: p.venue,
  }));
}

export type ReviewProduct = Awaited<ReturnType<typeof listProductsForReview>>[number];

export async function moderateProduct(productId: string, status: "APPROVED" | "REJECTED", note: string) {
  const { count } = await db.product.updateMany({
    where: { id: productId },
    data: { moderationStatus: status, moderationNote: status === "REJECTED" ? note : null },
  });
  if (count === 0) throw new ShopError("Produit introuvable.", 404);
}
