"use client";

import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { addToCart } from "@/components/shop/use-cart";
import type { MarketplaceProduct } from "@/modules/shop/marketplace.service";

export function AddButton({ product: p }: { product: MarketplaceProduct }) {
  const router = useRouter();
  const action = { label: "Voir le panier", onClick: () => router.push(`/venue/${p.venue.slug}/shop`) };
  return (
    <button
      type="button"
      aria-label={`Ajouter ${p.name} au panier`}
      onClick={() =>
        addToCart(p.venue, p.id, p.maxQuantity)
          ? toast.success(`Ajouté. À retirer chez ${p.venue.name}, ${p.venue.city}.`, { action })
          : toast.info("Vous avez déjà la quantité maximale de ce produit.", { action })
      }
      className="absolute z-10 bottom-2 end-2 w-10 h-10 rounded-full bg-white border border-neutral-200 text-neutral-950 hover:bg-primary-600 hover:border-primary-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
    >
      <Plus className="w-5 h-5" />
    </button>
  );
}
