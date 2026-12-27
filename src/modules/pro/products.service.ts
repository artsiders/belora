import type { Prisma, Product, ProductModerationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { ProductInput } from "@/lib/validations/checkout.schema";
import { ShopError } from "@/modules/shop/errors";
import { findBlockedTerm } from "@/modules/shop/rules";
import { getPlatformShopSettings } from "@/modules/shop/shop.service";
import { lockVenue, moveStock } from "@/modules/shop/stock.service";

export interface ProProduct {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  priceCents: number;
  vatRateBps: number;
  stock: number | null;
  stockReserved: number;
  lowStockThreshold: number;
  isActive: boolean;
  isLowStock: boolean;
  description: string | null;
  usageTips: string | null;
  ingredients: string | null;
  size: string | null;
  manufacturer: string | null;
  ean: string | null;
  images: string[];
  isOnline: boolean;
  isFeatured: boolean;
  maxPerOrder: number | null;
  order: number;
  moderationStatus: ProductModerationStatus;
  moderationNote: string | null;
}

export class ProductNotFoundError extends ShopError {
  constructor() {
    super("Produit introuvable.", 404);
  }
}

function toProProduct(p: Product): ProProduct {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    priceCents: p.priceCents,
    vatRateBps: p.vatRateBps,
    stock: p.stock,
    stockReserved: p.stockReserved,
    lowStockThreshold: p.lowStockThreshold,
    isActive: p.isActive,
    isLowStock: p.stock !== null && p.stock <= p.lowStockThreshold,
    description: p.description,
    usageTips: p.usageTips,
    ingredients: p.ingredients,
    size: p.size,
    manufacturer: p.manufacturer,
    ean: p.ean,
    images: p.images,
    isOnline: p.isOnline,
    isFeatured: p.isFeatured,
    maxPerOrder: p.maxPerOrder,
    order: p.order,
    moderationStatus: p.moderationStatus,
    moderationNote: p.moderationNote,
  };
}

export async function listProducts(venueId: string, opts: { activeOnly?: boolean } = {}) {
  const products = await db.product.findMany({
    where: { venueId, ...(opts.activeOnly ? { isActive: true } : {}) },
    orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
  });
  return products.map(toProProduct);
}

const PUBLIC_FIELDS = ["name", "brand", "category", "description", "usageTips", "ingredients", "size", "manufacturer", "images"] as const;

/** Règles de mise en ligne ; renvoie l'état de contrôle à enregistrer. */
async function checkOnlineRules(
  venueId: string,
  next: ProductInput,
  previous: Product | null
): Promise<Prisma.ProductUncheckedUpdateInput> {
  const rules = await getPlatformShopSettings();
  if (next.images.length > rules.maxImagesPerProduct) {
    throw new ShopError(`${rules.maxImagesPerProduct} photos maximum par produit.`);
  }
  const added = next.images.filter((id) => !previous?.images.includes(id));
  if (added.length && (await db.mediaAsset.count({ where: { id: { in: added }, venueId } })) !== new Set(added).size) {
    throw new ShopError("Une photo est introuvable : ajoutez-la de nouveau.");
  }
  if (!next.isOnline || !next.isActive) return {};

  if (next.priceCents <= 0) throw new ShopError("Indiquez un prix pour vendre ce produit en ligne.");
  if (rules.requirePhoto && next.images.length === 0) throw new ShopError("Ajoutez au moins une photo pour vendre ce produit en ligne.");
  if (rules.requireDescription && !next.description) throw new ShopError("Ajoutez une description pour vendre ce produit en ligne.");
  const blocked = findBlockedTerm([next.name, next.brand, next.category, next.description, next.usageTips, next.ingredients], rules.blockedTerms);
  if (blocked) throw new ShopError(`Ce produit ne peut pas être vendu en ligne : « ${blocked} » n'est pas autorisé.`);

  const becomesOnline = !previous || !previous.isOnline || !previous.isActive;
  if (becomesOnline && rules.maxProductsPerVenue !== null) {
    const online = await db.product.count({ where: { venueId, isActive: true, isOnline: true } });
    if (online >= rules.maxProductsPerVenue) {
      throw new ShopError(`Vous avez atteint la limite de ${rules.maxProductsPerVenue} produits en ligne.`);
    }
  }

  const contentChanged = !previous || PUBLIC_FIELDS.some((f) => JSON.stringify(previous[f]) !== JSON.stringify(next[f]));
  // Une fiche refusée repasse toujours par un contrôle après correction
  if (previous?.moderationStatus === "REJECTED") return contentChanged ? { moderationStatus: "PENDING", moderationNote: null } : {};
  if (rules.moderation === "ALL" && (contentChanged || becomesOnline)) return { moderationStatus: "PENDING", moderationNote: null };
  if (rules.moderation === "NONE" && !previous) return { moderationStatus: "APPROVED" };
  return {};
}

export async function createProduct(venueId: string, input: ProductInput, userId?: string) {
  const moderation = await checkOnlineRules(venueId, input, null);
  return db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: { ...input, ...(moderation as { moderationStatus?: ProductModerationStatus }), stock: input.stock === null ? null : 0, venueId },
    });
    if (!input.stock) return toProProduct(product);
    await moveStock(tx, { product, type: "COUNT", delta: input.stock, quantity: input.stock, note: "Stock de départ", userId });
    return toProProduct({ ...product, stock: input.stock });
  });
}

export async function updateProduct(venueId: string, id: string, input: Partial<ProductInput>, userId?: string) {
  const current = await db.product.findFirst({ where: { id, venueId } });
  if (!current) throw new ProductNotFoundError();
  const moderation = await checkOnlineRules(venueId, { ...current, ...input } as ProductInput, current);
  const { stock, ...fields } = input;

  return db.$transaction(async (tx) => {
    await lockVenue(tx, venueId);
    const product = await tx.product.update({ where: { id }, data: { ...fields, ...moderation } });
    if (stock !== undefined && stock !== product.stock) {
      if (stock === null) await tx.product.update({ where: { id }, data: { stock: null } });
      else {
        const from = product.stock ?? 0;
        if (product.stock === null) await tx.product.update({ where: { id }, data: { stock: 0 } });
        await moveStock(tx, { product, type: "COUNT", delta: stock - from, quantity: stock, userId });
      }
    }
    return toProProduct(await tx.product.findUniqueOrThrow({ where: { id } }));
  });
}

/** Supprime un produit jamais vendu ; sinon l'archive pour garder l'historique des tickets et des commandes. */
export async function deleteProduct(venueId: string, id: string): Promise<"deleted" | "archived"> {
  const product = await db.product.findFirst({
    where: { id, venueId },
    include: { _count: { select: { lines: true, orderLines: true } } },
  });
  if (!product) throw new ProductNotFoundError();
  if (product._count.lines + product._count.orderLines > 0) {
    await db.product.update({ where: { id }, data: { isActive: false } });
    return "archived";
  }
  await db.product.delete({ where: { id } });
  return "deleted";
}
