import Link from "next/link";
import { ProductImage } from "@/components/shop/product-image";
import { euros } from "@/modules/shop/format";
import type { MarketplaceProduct } from "@/modules/shop/marketplace.service";
import { AddButton } from "./add-button";

/** Produit d'un salon, sur l'accueil et la page Produits. */
export function ProductTile({ product: p, showVenue = true }: { product: MarketplaceProduct; showVenue?: boolean }) {
  return (
    <li className="group relative flex flex-col">
      <div className="relative">
        <ProductImage id={p.image} alt="" sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw" className="aspect-square w-full rounded-lg" />
        {p.maxQuantity > 0 && <AddButton product={p} />}
      </div>
      <Link href={`/venue/${p.venue.slug}/shop?product=${p.id}`} className="mt-2.5 text-sm font-semibold text-neutral-950 leading-snug line-clamp-2 group-hover:underline underline-offset-4 after:absolute after:inset-0">
        {p.name}
      </Link>
      {showVenue && (
        <span className="text-sm text-neutral-500 truncate">
          {p.venue.name}, {p.venue.city}
        </span>
      )}
      <span className="mt-1 text-sm font-bold text-neutral-950 tabular-nums">{p.maxQuantity > 0 ? euros(p.priceCents) : "Épuisé"}</span>
    </li>
  );
}
