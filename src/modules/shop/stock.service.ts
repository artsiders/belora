import type { Prisma, Product, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import type { StockOperationInput } from "@/lib/validations/checkout.schema";
import { ShopError } from "./errors";

type Tx = Prisma.TransactionClient;

/** Verrou par établissement : caisse, commandes et stock d'un même salon passent l'un après l'autre. */
export async function lockVenue(tx: Tx, venueId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${venueId}))`;
}

interface MoveInput {
  product: Pick<Product, "id" | "venueId">;
  type: StockMovementType;
  /** Variation du stock disponible. */
  delta: number;
  quantity: number;
  /** Variation du stock mis de côté. */
  reservedDelta?: number;
  /** Stock qui doit rester après une sortie. */
  keep?: number;
  note?: string | null;
  orderId?: string;
  saleTicketId?: string;
  userId?: string | null;
}

/**
 * Seul point d'écriture du stock : modifie la quantité et ajoute la ligne au journal.
 * Renvoie false si la quantité disponible est insuffisante.
 * À n'appeler que sur un produit dont le stock est suivi.
 */
export async function moveStock(tx: Tx, input: MoveInput): Promise<boolean> {
  const { product, delta, reservedDelta = 0, keep = 0 } = input;
  const { count } = await tx.product.updateMany({
    where: { id: product.id, ...(delta < 0 ? { stock: { gte: -delta + keep } } : {}) },
    data: {
      stock: { increment: delta },
      ...(reservedDelta ? { stockReserved: { increment: reservedDelta } } : {}),
    },
  });
  if (count === 0) return false;
  const { stock } = await tx.product.findUniqueOrThrow({ where: { id: product.id }, select: { stock: true } });
  // Suivi coupé entre-temps : la réservation est soldée, mais il n'y a plus de quantité à journaliser
  if (stock === null) return true;
  await tx.stockMovement.create({
    data: {
      venueId: product.venueId,
      productId: product.id,
      type: input.type,
      delta,
      quantity: input.quantity,
      balance: stock,
      note: input.note || null,
      orderId: input.orderId,
      saleTicketId: input.saleTicketId,
      userId: input.userId,
    },
  });
  return true;
}

const SIGN = { RECEIPT: 1, RETURN: 1, CABIN_USE: -1, LOSS: -1 } as const;

export async function applyStockOperation(venueId: string, productId: string, input: StockOperationInput, userId?: string) {
  return db.$transaction(async (tx) => {
    await lockVenue(tx, venueId);
    const product = await tx.product.findFirst({ where: { id: productId, venueId } });
    if (!product) throw new ShopError("Produit introuvable.", 404);
    if (product.stock === null) throw new ShopError("Activez d'abord le suivi du stock de ce produit.");

    // L'inventaire compte tout ce qui est physiquement au salon, y compris les commandes mises de côté
    const delta =
      input.type === "COUNT"
        ? input.quantity - product.stockReserved - product.stock
        : SIGN[input.type] * input.quantity;
    if (product.stock + delta < 0) {
      throw new ShopError(
        input.type === "COUNT"
          ? `${product.stockReserved} unité(s) sont mises de côté pour des commandes : annulez-en une avant de compter moins.`
          : `Il ne reste que ${product.stock} unité(s) disponible(s).`
      );
    }
    await moveStock(tx, { product, type: input.type, delta, quantity: input.quantity, note: input.note, userId });
  });
}

export interface StockMovementView {
  id: string;
  type: StockMovementType;
  delta: number;
  quantity: number;
  balance: number;
  note: string | null;
  createdAt: string;
}

export async function listMovements(venueId: string, productId: string): Promise<StockMovementView[]> {
  const rows = await db.stockMovement.findMany({
    where: { venueId, productId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map(({ id, type, delta, quantity, balance, note, createdAt }) => ({
    id, type, delta, quantity, balance, note, createdAt: createdAt.toISOString(),
  }));
}
