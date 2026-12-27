"use client";

import { Plus } from "lucide-react";
import { euros, hintLabel } from "@/modules/shop/format";
import type { PublicProduct } from "@/modules/shop/shop.service";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

interface ProductCardProps {
  product: PublicProduct;
  quantity: number;
  /** Reste possible dans la commande, toutes références confondues. */
  room: number;
  onQuantity: (quantity: number) => void;
  onOpen: () => void;
}

export function ProductCard({ product: p, quantity, room, onQuantity, onOpen }: ProductCardProps) {
  const hint = hintLabel(p.hint);
  const soldOut = p.maxQuantity === 0;
  return (
    <li className="flex flex-col">
      <button type="button" onClick={onOpen} className="group text-left cursor-pointer flex-1 flex flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600">
        <ProductImage id={p.images[0]} alt="" sizes="(min-width: 1280px) 260px, (min-width: 640px) 33vw, 50vw" className={`aspect-square w-full rounded-xl ${soldOut ? "opacity-50" : ""}`} />
        <span className="mt-3 block text-sm text-neutral-500">{[p.brand, p.size].filter(Boolean).join(" · ") || p.category}</span>
        <span className="block text-base font-semibold text-neutral-950 leading-snug group-hover:underline underline-offset-4">{p.name}</span>
      </button>
      <div className="mt-1 space-y-3">
        <p className="text-base font-semibold tabular-nums text-neutral-950">
          {euros(p.priceCents)}
          {hint && <span className="ms-2 text-sm font-normal text-neutral-500">{hint}</span>}
        </p>
        <div className="h-11 flex items-center">
          {!soldOut &&
            (quantity > 0 ? (
              <QuantityStepper label={p.name} value={quantity} max={Math.min(p.maxQuantity, quantity + room)} onChange={onQuantity} />
            ) : (
              <button type="button" disabled={room <= 0} onClick={() => onQuantity(1)} className="btn btn-outline btn-sm btn-block" aria-label={`Ajouter ${p.name} au panier`}>
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            ))}
        </div>
      </div>
    </li>
  );
}
