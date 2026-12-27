"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { PublicProduct } from "@/modules/shop/shop.service";

type Quantities = Record<string, number>;

const EVENT = "shop-cart";
const PREFIX = "cart:";
const NAME_PREFIX = "cart-name:";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

function read(slug: string): string {
  try {
    return localStorage.getItem(PREFIX + slug) ?? "{}";
  } catch {
    return "{}";
  }
}

function parse(raw: string): Quantities {
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return {};
    return Object.fromEntries(Object.entries(data).filter(([, q]) => Number.isInteger(q) && (q as number) > 0)) as Quantities;
  } catch {
    return {};
  }
}

const countUnits = (quantities: Quantities) => Object.values(quantities).reduce((acc, q) => acc + q, 0);

function save(slug: string, name: string, next: Quantities) {
  try {
    if (countUnits(next) > 0) {
      localStorage.setItem(PREFIX + slug, JSON.stringify(next));
      localStorage.setItem(NAME_PREFIX + slug, name);
    } else {
      localStorage.removeItem(PREFIX + slug);
      localStorage.removeItem(NAME_PREFIX + slug);
    }
  } catch {
    // Stockage indisponible (navigation privée) : le panier ne sera pas conservé
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Panier d'un salon, conservé sur l'appareil. Quantités et prix suivent toujours le catalogue affiché. */
export function useCart(slug: string, venueName: string, products: PublicProduct[]) {
  const raw = useSyncExternalStore(subscribe, () => read(slug), () => "{}");

  const lines = useMemo(() => {
    const quantities = parse(raw);
    return products.flatMap((product) => {
      const quantity = Math.min(quantities[product.id] ?? 0, product.maxQuantity);
      return quantity > 0 ? [{ product, quantity }] : [];
    });
  }, [raw, products]);

  const write = useCallback((next: Quantities) => save(slug, venueName, next), [slug, venueName]);

  // Un produit retiré ou épuisé quitte aussi le panier, pour que le compteur du menu reste juste
  useEffect(() => {
    const kept = Object.fromEntries(lines.map((l) => [l.product.id, l.quantity]));
    if (countUnits(kept) !== countUnits(parse(raw))) write(kept);
  }, [lines, raw, write]);

  return {
    lines,
    units: lines.reduce((acc, l) => acc + l.quantity, 0),
    totalCents: lines.reduce((acc, l) => acc + l.quantity * l.product.priceCents, 0),
    quantityOf: (id: string) => lines.find((l) => l.product.id === id)?.quantity ?? 0,
    setQuantity: (id: string, quantity: number) => {
      const next = Object.fromEntries(lines.map((l) => [l.product.id, l.quantity]));
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      write(next);
    },
    clear: () => write({}),
  };
}

export type Cart = ReturnType<typeof useCart>;

/** Ajout depuis une page qui mélange plusieurs salons. Faux si la quantité maximale est déjà atteinte. */
export function addToCart(venue: { slug: string; name: string }, productId: string, max: number): boolean {
  const quantities = parse(read(venue.slug));
  const quantity = quantities[productId] ?? 0;
  if (quantity >= max) return false;
  save(venue.slug, venue.name, { ...quantities, [productId]: quantity + 1 });
  return true;
}

export interface CartOverview {
  slug: string;
  name: string;
  units: number;
}

function readAll(): string {
  try {
    const carts: CartOverview[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const slug = key.slice(PREFIX.length);
      const units = countUnits(parse(read(slug)));
      if (units > 0) carts.push({ slug, name: localStorage.getItem(NAME_PREFIX + slug) ?? "Votre salon", units });
    }
    return JSON.stringify(carts.sort((a, b) => a.name.localeCompare(b.name, "fr")));
  } catch {
    return "[]";
  }
}

/** Un panier par salon : le retrait et le paiement se font chez chacun. */
export function useAllCarts(): CartOverview[] {
  const raw = useSyncExternalStore(subscribe, readAll, () => "[]");
  return useMemo(() => JSON.parse(raw) as CartOverview[], [raw]);
}
