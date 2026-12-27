"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, ShoppingBag } from "lucide-react";
import { useAllCarts } from "@/components/shop/use-cart";

/** Paniers en cours. Chaque salon a le sien, puisqu'on retire et règle sur place. */
export function CartButton() {
  const carts = useAllCarts();
  const units = carts.reduce((acc, c) => acc + c.units, 0);
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={units > 0 ? `Panier, ${units} article${units > 1 ? "s" : ""}` : "Panier vide"}
        className="relative w-10 h-10 flex items-center justify-center rounded-lg text-neutral-800 hover:bg-neutral-100 transition-colors cursor-pointer"
      >
        <ShoppingBag className="w-5 h-5" aria-hidden />
        {units > 0 && (
          <span className="absolute top-0 end-0 min-w-5 h-5 px-1 rounded-full bg-primary-600 text-white text-xs font-bold tabular-nums flex items-center justify-center" aria-hidden>
            {units}
          </span>
        )}
      </button>
      {isOpen && (
        <div className="absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white border border-neutral-200 shadow-lg z-50 overflow-hidden">
          {carts.length === 0 ? (
            <div className="p-5 space-y-3">
              <p className="text-sm text-neutral-600">Votre panier est vide.</p>
              <Link href="/products" onClick={() => setIsOpen(false)} className="btn btn-outline btn-sm">
                Voir les produits
              </Link>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-neutral-100">
                {carts.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/venue/${c.slug}/shop`} onClick={() => setIsOpen(false)} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-neutral-50 transition-colors">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-neutral-950 truncate">{c.name}</span>
                        <span className="block text-sm text-neutral-500">
                          {c.units} article{c.units > 1 ? "s" : ""}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {carts.length > 1 && <p className="px-5 py-3 text-sm text-neutral-500 border-t border-neutral-100">Une commande par salon, à retirer chez chacun.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
