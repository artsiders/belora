"use client";

import { useState } from "react";
import { Drawer } from "@/components/pro-dashboard/ui/drawer";
import { euros, hintLabel } from "@/modules/shop/format";
import type { PublicProduct } from "@/modules/shop/shop.service";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

interface ProductDetailsProps {
  product: PublicProduct;
  isOpen: boolean;
  quantity: number;
  room: number;
  onQuantity: (quantity: number) => void;
  onClose: () => void;
}

/** Monter avec une `key` par produit : la première photo est de nouveau sélectionnée. */
export function ProductDetails({ product: p, isOpen, quantity, room, onQuantity, onClose }: ProductDetailsProps) {
  const [active, setActive] = useState(0);
  const texts = [
    { title: "Conseils d'utilisation", text: p.usageTips },
    { title: "Composition", text: p.ingredients },
    { title: "Fabricant", text: p.manufacturer },
  ].filter((t) => t.text);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={p.name}
      subtitle={[p.brand, p.size].filter(Boolean).join(" · ")}
      width="md"
      footer={
        <div className="flex items-center justify-between gap-4 w-full">
          <p className="text-xl font-bold tabular-nums text-neutral-950">{euros(p.priceCents)}</p>
          {p.maxQuantity === 0 ? (
            <span className="text-sm text-neutral-500">Indisponible</span>
          ) : quantity > 0 ? (
            <QuantityStepper label={p.name} value={quantity} max={Math.min(p.maxQuantity, quantity + room)} onChange={onQuantity} />
          ) : (
            <button type="button" disabled={room <= 0} onClick={() => onQuantity(1)} className="btn btn-primary">
              Ajouter au panier
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <ProductImage id={p.images[active]} alt={p.name} sizes="(min-width: 448px) 400px, 100vw" className="aspect-square w-full rounded-xl" />
        {p.images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {p.images.map((id, i) => (
              <button
                key={id}
                type="button"
                aria-label={`Photo ${i + 1}`}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
                className={`shrink-0 rounded-lg border-2 overflow-hidden cursor-pointer ${i === active ? "border-primary-600" : "border-transparent"}`}
              >
                <ProductImage id={id} alt="" sizes="64px" className="w-16 h-16" />
              </button>
            ))}
          </div>
        )}
        {hintLabel(p.hint) && p.maxQuantity > 0 && <p className="text-sm text-neutral-600">{hintLabel(p.hint)}</p>}
        {p.description && <p className="text-base text-neutral-700 leading-relaxed whitespace-pre-line">{p.description}</p>}
        {texts.map((t) => (
          <section key={t.title} className="pt-5 border-t border-neutral-200">
            <h4 className="text-sm font-semibold text-neutral-950 mb-1">{t.title}</h4>
            <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">{t.text}</p>
          </section>
        ))}
      </div>
    </Drawer>
  );
}
