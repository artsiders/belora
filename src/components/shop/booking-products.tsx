"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { euros, hintLabel } from "@/modules/shop/format";
import { discountedPrice } from "@/modules/shop/rules";
import type { PublicShop } from "@/modules/shop/shop.service";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

export type BookingProducts = Record<string, number>;

/** Boutique du salon pendant la réservation. Une erreur de chargement ne gêne jamais la prise de rendez-vous. */
export function useBookingShop(slug: string, enabled: boolean) {
  const { data } = useQuery({
    queryKey: ["shop", slug],
    queryFn: async () => (await apiClient.get<{ shop: PublicShop | null }>(`/venues/${slug}/shop`)).data.shop,
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
  if (!enabled || !data?.settings.suggestInBooking || !data.settings.pickupWithBooking) return null;
  const products = data.products.filter((p) => p.maxQuantity > 0).slice(0, data.settings.suggestionCount);
  return products.length > 0 ? { settings: data.settings, products } : null;
}

export type BookingShop = NonNullable<ReturnType<typeof useBookingShop>>;

export function bookingProductLines(shop: BookingShop | null, chosen: BookingProducts) {
  return (shop?.products ?? []).flatMap((product) => {
    const quantity = Math.min(chosen[product.id] ?? 0, product.maxQuantity);
    return quantity > 0 ? [{ product, quantity, unitPriceCents: discountedPrice(product.priceCents, shop!.settings.bookingDiscountPercent) }] : [];
  });
}

/** Commande minimum non atteinte : montant manquant, sinon 0. */
export function bookingMissingCents(shop: BookingShop | null, chosen: BookingProducts) {
  const lines = bookingProductLines(shop, chosen);
  if (!shop || lines.length === 0) return 0;
  return Math.max(0, shop.settings.minOrderCents - lines.reduce((acc, l) => acc + l.product.priceCents * l.quantity, 0));
}

export function BookingProductsPicker({ shop, value, onChange }: { shop: BookingShop; value: BookingProducts; onChange: (v: BookingProducts) => void }) {
  const { bookingDiscountPercent: discount, maxUnitsPerOrder } = shop.settings;
  const units = bookingProductLines(shop, value).reduce((acc, l) => acc + l.quantity, 0);
  const missing = bookingMissingCents(shop, value);
  return (
    <fieldset className="pt-5 border-t border-neutral-200">
      <legend className="sr-only">Produits à emporter</legend>
      <h3 className="text-base font-bold text-neutral-950" aria-hidden>
        Des produits à emporter ?
      </h3>
      <p className="text-sm text-neutral-600 mt-0.5">
        Facultatif. Ils vous attendront à votre rendez-vous{discount > 0 ? `, avec ${discount} % de remise` : ""}.
      </p>
      <ul className="mt-3 divide-y divide-neutral-100">
        {shop.products.map((p) => {
          const quantity = Math.min(value[p.id] ?? 0, p.maxQuantity);
          const price = discountedPrice(p.priceCents, discount);
          return (
            <li key={p.id} className="py-3 flex flex-wrap sm:flex-nowrap items-center gap-3">
              <ProductImage id={p.images[0]} alt="" sizes="48px" className="w-12 h-12 rounded-lg shrink-0" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-neutral-950">{p.name}</p>
                <p className="text-neutral-600 tabular-nums">
                  {discount > 0 && <s className="text-neutral-400 me-1.5">{euros(p.priceCents)}</s>}
                  {euros(price)}
                  {p.hint && ` · ${hintLabel(p.hint)}`}
                </p>
              </div>
              <QuantityStepper label={p.name} value={quantity} max={Math.min(p.maxQuantity, quantity + maxUnitsPerOrder - units)} onChange={(n) => onChange({ ...value, [p.id]: n })} />
            </li>
          );
        })}
      </ul>
      {missing > 0 && <p className="text-sm text-rose-600">Ajoutez {euros(missing)} de produits pour atteindre le minimum de commande, ou retirez-les.</p>}
    </fieldset>
  );
}
