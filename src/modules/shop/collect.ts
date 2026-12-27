import type { Prisma } from "@prisma/client";
import { ShopError } from "./errors";
import { shopCommission } from "./rules";
import { readPlatformShopSettings } from "./settings";
import { moveStock } from "./stock.service";

export const OPEN_ORDER_STATUSES = ["PENDING", "CONFIRMED", "READY"] as const;

interface CollectInput {
  venueId: string;
  saleTicketId: string;
  collected: { orderLineId: string; quantity: number; paidCents: number }[];
}

/**
 * Solde les commandes dont des lignes figurent sur le ticket : les produits remis sortent du stock
 * mis de côté, ceux que le client ne prend pas sont remis en vente.
 * Appelée dans la transaction de caisse, sous le verrou de l'établissement.
 */
export async function collectOrders(tx: Prisma.TransactionClient, input: CollectInput) {
  if (input.collected.length === 0) return;
  const byLine = new Map(input.collected.map((c) => [c.orderLineId, c]));
  const orders = await tx.productOrder.findMany({
    where: { venueId: input.venueId, lines: { some: { id: { in: [...byLine.keys()] } } } },
    include: { lines: { include: { product: true } } },
  });
  const setting = await tx.platformSetting.findFirst({ orderBy: { updatedAt: "asc" }, select: { shopSettings: true } });
  const limits = readPlatformShopSettings(setting?.shopSettings);

  for (const order of orders) {
    let paidCents = 0;
    for (const line of order.lines) {
      const taken = byLine.get(line.id);
      const quantity = taken?.quantity ?? 0;
      paidCents += taken?.paidCents ?? 0;
      await tx.productOrderLine.update({ where: { id: line.id }, data: { collectedQuantity: quantity } });
      if (!line.stockTracked || !line.product) continue;
      const left = line.quantity - quantity;
      const base = { product: line.product, orderId: order.id };
      if (quantity > 0) {
        await moveStock(tx, { ...base, type: "PICKUP", delta: 0, quantity, reservedDelta: -quantity, saleTicketId: input.saleTicketId });
      }
      if (left > 0) await moveStock(tx, { ...base, type: "RELEASE", delta: left, quantity: left, reservedDelta: -left });
    }
    const { count } = await tx.productOrder.updateMany({
      where: { id: order.id, status: { in: [...OPEN_ORDER_STATUSES] } },
      data: {
        status: "COLLECTED",
        collectedAt: new Date(),
        saleTicketId: input.saleTicketId,
        commissionCents: shopCommission(order.commissionRate, paidCents, limits),
      },
    });
    if (count === 0) throw new ShopError(`La commande ${order.reference} n'est plus en cours.`);
  }
}
