import { Prisma, type Product } from "@prisma/client";
import { db } from "@/lib/db";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { hasActiveAccess, resolveSubscriptionState } from "@/modules/billing/subscription-state";
import { ShopError } from "./errors";
import { maxQuantity, onlineStock, stockHint, type StockHint } from "./rules";
import {
  readPlatformShopSettings,
  resolveVenueShopSettings,
  toVenueOverrides,
  type PlatformShopSettings,
  type VenueShopSettings,
} from "./settings";

export async function getPlatformShopSettings(): Promise<PlatformShopSettings> {
  return readPlatformShopSettings((await getPlatformSettings()).shopSettings);
}

/** Ce qui empêche la boutique d'être visible, dans l'ordre où le salon peut agir. */
export type ShopClosedReason = "PLATFORM" | "ACTIVITY" | "BLOCKED" | "PLAN" | "SUBSCRIPTION" | "DISABLED" | "UNPUBLISHED";

export async function getShopContext(where: { id: string } | { slug: string }) {
  const [venue, setting] = await Promise.all([
    db.venue.findUnique({ where, include: { activity: true, subscription: { include: { plan: true } } } }),
    getPlatformSettings(),
  ]);
  if (!venue) return null;
  const platform = readPlatformShopSettings(setting.shopSettings);
  const settings = resolveVenueShopSettings(platform, venue.shopSettings);

  let closedReason: ShopClosedReason | null = null;
  if (!platform.enabled || setting.maintenanceMode) closedReason = "PLATFORM";
  else if (venue.activity && !venue.activity.shopAllowed) closedReason = "ACTIVITY";
  else if (venue.shopBlocked) closedReason = "BLOCKED";
  else if (venue.subscription && !venue.subscription.plan.includesShop) closedReason = "PLAN";
  else if (venue.subscription && !hasActiveAccess(resolveSubscriptionState(venue.subscription))) closedReason = "SUBSCRIPTION";
  else if (!settings.enabled) closedReason = "DISABLED";
  else if (venue.status !== "PUBLISHED") closedReason = "UNPUBLISHED";

  return { venue, platform, settings, closedReason, isOpen: closedReason === null };
}

export type ShopContext = NonNullable<Awaited<ReturnType<typeof getShopContext>>>;

/* ------------------------------------------------------------ Vue publique */

export interface PublicProduct {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  priceCents: number;
  size: string | null;
  description: string | null;
  usageTips: string | null;
  ingredients: string | null;
  manufacturer: string | null;
  images: string[];
  isFeatured: boolean;
  /** 0 = indisponible. */
  maxQuantity: number;
  hint: StockHint;
}

export interface PublicShop {
  venue: { id: string; slug: string; name: string; address: string; city: string };
  settings: Pick<
    VenueShopSettings,
    | "title" | "intro" | "pickupWithBooking" | "pickupStandalone" | "prepHours" | "holdDays" | "pickupInstructions"
    | "bookingDiscountPercent" | "autoAccept" | "requireAccount" | "allowNote" | "minOrderCents" | "maxUnitsPerOrder"
    | "showOnVenuePage" | "venuePageCount" | "suggestInBooking" | "suggestionCount"
  >;
  products: PublicProduct[];
}

export const PUBLIC_PRODUCT_WHERE = { isActive: true, isOnline: true, moderationStatus: "APPROVED" } satisfies Prisma.ProductWhereInput;

function toPublicProduct(p: Product, settings: VenueShopSettings): PublicProduct {
  const available = onlineStock(p.stock, settings.safetyStock);
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    priceCents: p.priceCents,
    size: p.size,
    description: p.description,
    usageTips: p.usageTips,
    ingredients: p.ingredients,
    manufacturer: p.manufacturer,
    images: p.images,
    isFeatured: p.isFeatured,
    maxQuantity: maxQuantity(available, p.maxPerOrder, settings),
    hint: stockHint(available, p.lowStockThreshold, settings.stockDisplay),
  };
}

/** Boutique telle que la voit un client ; null si elle est fermée. */
export async function getPublicShop(slug: string): Promise<PublicShop | null> {
  const ctx = await getShopContext({ slug: slug.toLowerCase().trim() });
  if (!ctx?.isOpen) return null;
  const { venue, settings: s } = ctx;
  const rows = await db.product.findMany({
    where: { venueId: venue.id, ...PUBLIC_PRODUCT_WHERE },
    orderBy: [{ isFeatured: "desc" }, { order: "asc" }, { name: "asc" }],
  });
  const products = rows
    .map((p) => toPublicProduct(p, s))
    .filter((p) => s.soldOutDisplay === "SHOW" || p.maxQuantity > 0)
    .sort((a, b) => Number(b.maxQuantity > 0) - Number(a.maxQuantity > 0));
  return {
    venue: { id: venue.id, slug: venue.slug, name: venue.name, address: venue.address, city: `${venue.postalCode} ${venue.city}` },
    settings: {
      title: s.title, intro: s.intro, pickupWithBooking: s.pickupWithBooking, pickupStandalone: s.pickupStandalone,
      prepHours: s.prepHours, holdDays: s.holdDays, pickupInstructions: s.pickupInstructions,
      bookingDiscountPercent: s.bookingDiscountPercent, autoAccept: s.autoAccept, requireAccount: s.requireAccount,
      allowNote: s.allowNote, minOrderCents: s.minOrderCents, maxUnitsPerOrder: s.maxUnitsPerOrder,
      showOnVenuePage: s.showOnVenuePage, venuePageCount: s.venuePageCount, suggestInBooking: s.suggestInBooking,
      suggestionCount: s.suggestionCount,
    },
    products,
  };
}

/* ----------------------------------------------------- Réglages côté salon */

export interface ProShopOverview {
  slug: string;
  settings: VenueShopSettings;
  /** Valeurs proposées par la plateforme, pour signaler les réglages modifiés. */
  defaults: VenueShopSettings;
  lockedKeys: string[];
  closedReason: ShopClosedReason | null;
  rules: Pick<PlatformShopSettings, "categories" | "maxImagesPerProduct" | "requirePhoto" | "requireDescription" | "moderation" | "maxProductsPerVenue">;
  commissionRate: number;
  counts: { online: number; pendingReview: number; rejected: number };
}

export async function getProShopOverview(venueId: string): Promise<ProShopOverview> {
  const ctx = await getShopContext({ id: venueId });
  if (!ctx) throw new ShopError("Établissement introuvable.", 404);
  const { platform, venue } = ctx;
  const [online, pendingReview, rejected] = await Promise.all([
    db.product.count({ where: { venueId, ...PUBLIC_PRODUCT_WHERE } }),
    db.product.count({ where: { venueId, isActive: true, isOnline: true, moderationStatus: "PENDING" } }),
    db.product.count({ where: { venueId, isActive: true, isOnline: true, moderationStatus: "REJECTED" } }),
  ]);
  return {
    slug: venue.slug,
    settings: ctx.settings,
    defaults: resolveVenueShopSettings(platform, null),
    lockedKeys: platform.lockedKeys,
    closedReason: ctx.closedReason,
    rules: {
      categories: platform.categories,
      maxImagesPerProduct: platform.maxImagesPerProduct,
      requirePhoto: platform.requirePhoto,
      requireDescription: platform.requireDescription,
      moderation: platform.moderation,
      maxProductsPerVenue: platform.maxProductsPerVenue,
    },
    commissionRate: platform.commissionMode === "DISABLED" ? 0 : venue.shopCommissionRate ?? platform.commissionRate,
    counts: { online, pendingReview, rejected },
  };
}

export async function updateVenueShopSettings(venueId: string, form: VenueShopSettings) {
  const platform = await getPlatformShopSettings();
  await db.venue.update({
    where: { id: venueId },
    data: { shopSettings: toVenueOverrides(platform, form) as Prisma.InputJsonObject },
  });
  return getProShopOverview(venueId);
}
