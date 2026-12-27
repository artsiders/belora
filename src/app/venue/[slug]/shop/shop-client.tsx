"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Drawer } from "@/components/pro-dashboard/ui/drawer";
import { CartSummary } from "@/components/shop/cart-summary";
import { CheckoutDrawer } from "@/components/shop/checkout-drawer";
import { ProductCard } from "@/components/shop/product-card";
import { ProductDetails } from "@/components/shop/product-details";
import { useCart } from "@/components/shop/use-cart";
import { euros, formatHours } from "@/modules/shop/format";
import type { PublicShop } from "@/modules/shop/shop.service";

const SEARCH_FROM = 9;

function pickupSentence(s: PublicShop["settings"]) {
  const standalone = s.prepHours === 0 ? "en passant au salon" : `en passant au salon, ${formatHours(s.prepHours)} après la commande`;
  const modes = [s.pickupWithBooking && "pendant un rendez-vous", s.pickupStandalone && standalone].filter(Boolean).join(" ou ");
  const discount = s.pickupWithBooking && s.bookingDiscountPercent > 0 ? ` ${s.bookingDiscountPercent} % de remise si vous les prenez pendant un rendez-vous.` : "";
  return `Réservez ici, récupérez et réglez vos produits ${modes}.${discount}`;
}

function ShopView({ initialShop }: { initialShop: PublicShop }) {
  const params = useSearchParams();
  const source = params.get("source") === "direct" ? "direct" : "marketplace";
  const { data } = useQuery({
    queryKey: ["shop", initialShop.venue.slug],
    queryFn: async () => (await apiClient.get<{ shop: PublicShop | null }>(`/venues/${initialShop.venue.slug}/shop`)).data.shop,
    initialData: initialShop,
    staleTime: 30_000,
  });
  const shop = data ?? initialShop;
  const { venue, settings, products } = shop;
  const cart = useCart(venue.slug, venue.name, products);
  const room = settings.maxUnitsPerOrder - cart.units;

  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<"cart" | "checkout" | null>(null);
  const [details, setDetails] = useState<{ id: string; isOpen: boolean } | null>(() => {
    const id = params.get("product");
    return id ? { id, isOpen: true } : null;
  });

  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "fr")), [products]);
  const q = search.trim().toLowerCase();
  const visible = products.filter((p) => (!category || p.category === category) && (!q || [p.name, p.brand, p.category].some((t) => t?.toLowerCase().includes(q))));
  const detail = products.find((p) => p.id === details?.id);

  return (
    <div className="container mx-auto px-4 pt-6 pb-28 lg:pb-16">
      <nav aria-label="Fil d'Ariane" className="text-sm text-neutral-500 flex items-center gap-2">
        <Link href={`/venue/${venue.slug}`} className="hover:text-neutral-900">
          {venue.name}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-neutral-900">Boutique</span>
      </nav>

      <header className="mt-6 pb-8 border-b border-neutral-200">
        <div className="max-w-3xl">
        <h1 className="font-display text-3xl sm:text-4xl text-neutral-950">{settings.title || `La boutique de ${venue.name}`}</h1>
        {settings.intro && <p className="mt-3 text-base text-neutral-700 leading-relaxed">{settings.intro}</p>}
        <p className="mt-3 text-base text-neutral-700">{pickupSentence(settings)}</p>
        <p className="mt-2 text-sm text-neutral-500 flex items-center gap-1.5">
          <MapPin className="w-4 h-4 shrink-0" aria-hidden />
          {venue.address}, {venue.city}
        </p>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-10 items-start">
        <div>
          {(categories.length > 1 || products.length >= SEARCH_FROM) && (
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {categories.length > 1 && (
                <div role="group" aria-label="Rayons" className="flex gap-5 overflow-x-auto">
                  {[null, ...categories].map((c) => (
                    <button
                      key={c ?? "all"}
                      type="button"
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                      className={`py-2 text-sm font-semibold whitespace-nowrap border-b-2 cursor-pointer ${
                        category === c ? "border-primary-600 text-neutral-950" : "border-transparent text-neutral-500 hover:text-neutral-900"
                      }`}
                    >
                      {c ?? "Tout"}
                    </button>
                  ))}
                </div>
              )}
              {products.length >= SEARCH_FROM && (
                <div className="relative w-full sm:w-60 shrink-0">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" aria-hidden />
                  <input type="search" aria-label="Rechercher un produit" placeholder="Rechercher" value={search} onChange={(e) => setSearch(e.target.value)} className="input input-sm w-full ps-9" />
                </div>
              )}
            </div>
          )}

          {products.length === 0 ? (
            <p className="py-12 text-base text-neutral-600">Les produits arrivent bientôt dans cette boutique.</p>
          ) : visible.length === 0 ? (
            <p className="py-12 text-base text-neutral-600">Aucun produit ne correspond à votre recherche.</p>
          ) : (
            <ul className="grid grid-cols-2 md:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-10">
              {visible.map((p) => (
                <ProductCard key={p.id} product={p} quantity={cart.quantityOf(p.id)} room={room} onQuantity={(n) => cart.setQuantity(p.id, n)} onOpen={() => setDetails({ id: p.id, isOpen: true })} />
              ))}
            </ul>
          )}
        </div>

        <aside aria-label="Panier" className="hidden lg:block sticky top-24 p-5 rounded-xl border border-neutral-200">
          <h2 className="text-base font-bold text-neutral-950 mb-4">Votre panier</h2>
          <CartSummary cart={cart} settings={settings} onCheckout={() => setPanel("checkout")} />
        </aside>
      </div>

      {cart.units > 0 && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 p-4 bg-white border-t border-neutral-200">
          <button type="button" onClick={() => setPanel("cart")} className="btn btn-primary btn-block">
            Voir le panier ({cart.units}) · {euros(cart.totalCents)}
          </button>
        </div>
      )}

      <Drawer isOpen={panel === "cart"} onClose={() => setPanel(null)} title="Votre panier" width="md">
        <CartSummary cart={cart} settings={settings} onCheckout={() => setPanel("checkout")} />
      </Drawer>
      <CheckoutDrawer shop={shop} cart={cart} source={source} isOpen={panel === "checkout"} onClose={() => setPanel(null)} />
      {detail && details && (
        <ProductDetails
          key={detail.id}
          product={detail}
          isOpen={details.isOpen}
          quantity={cart.quantityOf(detail.id)}
          room={room}
          onQuantity={(n) => cart.setQuantity(detail.id, n)}
          onClose={() => setDetails({ ...details, isOpen: false })}
        />
      )}
    </div>
  );
}

export function ShopClient(props: { initialShop: PublicShop }) {
  return (
    <Suspense>
      <ShopView {...props} />
    </Suspense>
  );
}
