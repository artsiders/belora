import Link from "next/link";
import { ActivityIcon, type CircleIconId } from "./activity-icon";

export interface CircleItem {
  slug: string;
  name: string;
  href: string;
  icon: CircleIconId;
}

const PRODUCTS: CircleItem = { slug: "products", name: "Produits", href: "/products", icon: "products" };

interface ActivityCirclesProps {
  items: CircleItem[];
  activeSlug: string;
  /** Ajoute « Produits » au bout, quand au moins un salon en vend. */
  withProducts: boolean;
  keepScroll?: boolean;
}

/** Filtre rond : accueil, recherche, pages métier et produits. */
export function ActivityCircles({ items, activeSlug, withProducts, keepScroll = false }: ActivityCirclesProps) {
  return (
    <nav aria-label="Métiers et produits" className="flex items-start justify-between gap-4 sm:gap-6 lg:gap-8 overflow-x-auto no-scrollbar px-1 py-2 select-none">
      {(withProducts ? [...items, PRODUCTS] : items).map((item) => {
        const isActive = item.slug === activeSlug;
        return (
          <Link
            key={item.slug}
            href={item.href}
            scroll={!keepScroll || item === PRODUCTS}
            aria-current={isActive ? "true" : undefined}
            className="group flex flex-col items-center shrink-0 min-w-16 sm:min-w-19 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
          >
            <span
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-all duration-200 ease-belora ${
                isActive
                  ? "bg-neutral-900 text-white shadow-2xs ring-2 ring-primary-600/35 ring-offset-2 ring-offset-white"
                  : "bg-neutral-50 border border-neutral-200/80 text-neutral-700 group-hover:bg-neutral-100/90 group-hover:border-neutral-300 group-hover:text-neutral-950 group-hover:ring-2 group-hover:ring-offset-2 group-hover:ring-offset-white group-hover:ring-primary-600/25"
              }`}
            >
              <ActivityIcon id={item.icon} />
            </span>
            <span className={`mt-2.5 text-sm tracking-tight text-center leading-tight ${isActive ? "font-bold text-neutral-950" : "font-medium text-neutral-600 group-hover:text-neutral-950"}`}>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
