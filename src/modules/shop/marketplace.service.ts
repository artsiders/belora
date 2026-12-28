import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { activeSubscriptionWhere } from "@/modules/billing/subscription-state";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import type { MarketplaceQuery } from "@/lib/validations/marketplace.schema";
import { maxQuantity, onlineStock } from "./rules";
import { readPlatformShopSettings, resolveVenueShopSettings, type VenueShopSettings } from "./settings";
import { PUBLIC_PRODUCT_WHERE } from "./shop.service";

/** Établissement visible du public : publié, abonnement en cours (sans abonnement : données antérieures), santé ouverte s'il en relève. */
export async function publicVenueWhere(): Promise<Prisma.VenueWhereInput> {
  const { healthEnabled } = await getPlatformSettings();
  return { status: "PUBLISHED", OR: [{ subscription: { is: null } }, activeSubscriptionWhere()], ...(healthEnabled ? {} : { NOT: { activity: { is: { isHealth: true } } } }) };
}

interface OpenShop {
  id: string;
  slug: string;
  name: string;
  city: string;
  settings: VenueShopSettings;
}

/** Même règle d'ouverture que `getShopContext`, appliquée à tous les salons à la fois. */
export async function listOpenShops(): Promise<OpenShop[]> {
  const setting = await getPlatformSettings();
  const platform = readPlatformShopSettings(setting.shopSettings);
  if (!platform.enabled || setting.maintenanceMode) return [];
  const venues = await db.venue.findMany({
    where: {
      AND: [
        await publicVenueWhere(),
        { shopBlocked: false, shopSettings: { path: ["enabled"], equals: true } },
        { OR: [{ activityId: null }, { activity: { is: { shopAllowed: true } } }] },
        { OR: [{ subscription: { is: null } }, { subscription: { is: { plan: { includesShop: true } } } }] },
      ],
    },
    select: { id: true, slug: true, name: true, city: true, shopSettings: true },
  });
  return venues.map(({ shopSettings, ...v }) => ({ ...v, settings: resolveVenueShopSettings(platform, shopSettings) }));
}

/** Produits en ligne et réellement disponibles, compte tenu du stock gardé par chaque salon. */
function availableWhere(shops: OpenShop[]): Prisma.ProductWhereInput {
  const bySafety = new Map<number, string[]>();
  for (const s of shops) bySafety.set(s.settings.safetyStock, [...(bySafety.get(s.settings.safetyStock) ?? []), s.id]);
  return {
    ...PUBLIC_PRODUCT_WHERE,
    OR: [...bySafety].map(([safety, ids]) => ({ venueId: { in: ids }, OR: [{ stock: null }, { stock: { gt: safety } }] })),
  };
}

/** Salons qui ont au moins un produit à vendre en ligne en ce moment. */
export async function venueIdsWithProducts(): Promise<Set<string>> {
  const shops = await listOpenShops();
  if (shops.length === 0) return new Set();
  const rows = await db.product.groupBy({ by: ["venueId"], where: availableWhere(shops) });
  return new Set(rows.map((r) => r.venueId));
}

export interface MarketplaceProduct {
  id: string;
  name: string;
  category: string | null;
  size: string | null;
  priceCents: number;
  image: string | null;
  maxQuantity: number;
  venue: { slug: string; name: string; city: string };
}

export interface MarketplacePage {
  products: MarketplaceProduct[];
  total: number;
  page: number;
  pageCount: number;
  /** Choix proposés dans les filtres, tous produits confondus. */
  categories: string[];
  cities: string[];
}

const PAGE_SIZE = 24;
const ORDER: Record<MarketplaceQuery["sort"], Prisma.ProductOrderByWithRelationInput[]> = {
  // Position dans chaque boutique : les salons alternent au lieu de se suivre en bloc
  selection: [{ isFeatured: "desc" }, { order: "asc" }, { id: "asc" }],
  "price-asc": [{ priceCents: "asc" }, { id: "asc" }],
  "price-desc": [{ priceCents: "desc" }, { id: "asc" }],
  new: [{ createdAt: "desc" }, { id: "asc" }],
};

export async function listMarketplaceProducts(query: MarketplaceQuery, pageSize = PAGE_SIZE): Promise<MarketplacePage> {
  const shops = await listOpenShops();
  const empty: MarketplacePage = { products: [], total: 0, page: 1, pageCount: 1, categories: [], cities: [] };
  if (shops.length === 0) return empty;

  const available = availableWhere(shops);
  const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });
  const filters: Prisma.ProductWhereInput[] = [available];
  if (query.category) filters.push({ category: { equals: query.category, mode: "insensitive" } });
  if (query.city) filters.push({ venue: { city: contains(query.city) } });
  if (query.min !== undefined) filters.push({ priceCents: { gte: query.min * 100 } });
  if (query.max !== undefined) filters.push({ priceCents: { lte: query.max * 100 } });
  for (const word of (query.q ?? "").split(/\s+/).filter(Boolean)) {
    filters.push({ OR: [{ name: contains(word) }, { brand: contains(word) }, { category: contains(word) }, { description: contains(word) }, { venue: { name: contains(word) } }] });
  }
  const where = { AND: filters };

  const [total, facets] = await Promise.all([
    db.product.count({ where }),
    db.product.groupBy({ by: ["category", "venueId"], where: available }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(query.page, pageCount);
  const rows = await db.product.findMany({ where, orderBy: ORDER[query.sort], skip: (page - 1) * pageSize, take: pageSize });

  const shopById = new Map(shops.map((s) => [s.id, s]));
  const sorted = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "fr"));
  return {
    products: rows.map((p) => {
      const { settings, slug, name, city } = shopById.get(p.venueId)!;
      return {
        id: p.id, name: p.name, category: p.category, size: p.size, priceCents: p.priceCents, image: p.images[0] ?? null,
        maxQuantity: maxQuantity(onlineStock(p.stock, settings.safetyStock), p.maxPerOrder, settings),
        venue: { slug, name, city },
      };
    }),
    total, page, pageCount,
    categories: sorted(facets.map((f) => f.category)),
    cities: sorted(facets.map((f) => shopById.get(f.venueId)?.city)),
  };
}
