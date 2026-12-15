import { db } from "@/lib/db";
import type { Product } from "@prisma/client";
import type { ProductInput } from "@/lib/validations/checkout.schema";

export interface ProProduct {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  priceCents: number;
  vatRateBps: number;
  stock: number | null;
  lowStockThreshold: number;
  isActive: boolean;
  isLowStock: boolean;
}

export class ProductNotFoundError extends Error {
  status = 404;
  constructor() {
    super("Produit introuvable.");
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
    lowStockThreshold: p.lowStockThreshold,
    isActive: p.isActive,
    isLowStock: p.stock !== null && p.stock <= p.lowStockThreshold,
  };
}

export async function listProducts(venueId: string, opts: { activeOnly?: boolean } = {}) {
  const products = await db.product.findMany({
    where: { venueId, ...(opts.activeOnly ? { isActive: true } : {}) },
    orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
  });
  return products.map(toProProduct);
}

export async function createProduct(venueId: string, input: ProductInput) {
  return toProProduct(await db.product.create({ data: { ...input, venueId } }));
}

export async function updateProduct(venueId: string, id: string, input: Partial<ProductInput>) {
  const { count } = await db.product.updateMany({ where: { id, venueId }, data: input });
  if (count === 0) throw new ProductNotFoundError();
  return toProProduct(await db.product.findUniqueOrThrow({ where: { id } }));
}

/** Supprime un produit jamais vendu ; sinon l'archive pour garder l'historique des tickets. */
export async function deleteProduct(venueId: string, id: string): Promise<"deleted" | "archived"> {
  const product = await db.product.findFirst({ where: { id, venueId }, include: { _count: { select: { lines: true } } } });
  if (!product) throw new ProductNotFoundError();
  if (product._count.lines > 0) {
    await db.product.update({ where: { id }, data: { isActive: false } });
    return "archived";
  }
  await db.product.delete({ where: { id } });
  return "deleted";
}
