"use client";

import { euros } from "@/modules/shop/format";
import type { PublicShop } from "@/modules/shop/shop.service";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";
import type { Cart } from "./use-cart";

/** Contenu du panier et bouton de commande : colonne sur grand écran, tiroir sur mobile. */
export function CartSummary({ cart, settings, onCheckout }: { cart: Cart; settings: PublicShop["settings"]; onCheckout: () => void }) {
  if (cart.lines.length === 0) {
    return <p className="text-sm text-neutral-500">Votre panier est vide. Vous réglerez vos produits au salon, au moment du retrait.</p>;
  }
  const missing = settings.minOrderCents - cart.totalCents;
  const room = settings.maxUnitsPerOrder - cart.units;
  return (
    <div className="space-y-5">
      <ul className="divide-y divide-neutral-200">
        {cart.lines.map(({ product: p, quantity }) => (
          <li key={p.id} className="py-4 first:pt-0 flex gap-3">
            <ProductImage id={p.images[0]} alt="" sizes="56px" className="w-14 h-14 rounded-lg shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-3 text-sm">
                <p className="font-semibold text-neutral-950">{p.name}</p>
                <p className="font-semibold tabular-nums text-neutral-950 shrink-0">{euros(p.priceCents * quantity)}</p>
              </div>
              <div className="mt-2">
                <QuantityStepper label={p.name} value={quantity} max={Math.min(p.maxQuantity, quantity + room)} onChange={(q) => cart.setQuantity(p.id, q)} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="pt-4 border-t border-neutral-200 flex items-baseline justify-between">
        <span className="text-sm text-neutral-600">À régler au salon</span>
        <span className="text-xl font-bold tabular-nums text-neutral-950">{euros(cart.totalCents)}</span>
      </div>
      {missing > 0 && <p className="text-sm text-neutral-600">Encore {euros(missing)} pour atteindre le minimum de commande.</p>}
      <button type="button" disabled={missing > 0} onClick={onCheckout} className="btn btn-primary btn-block">
        Choisir le retrait
      </button>
    </div>
  );
}
