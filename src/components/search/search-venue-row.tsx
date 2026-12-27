import Image from "next/image";
import Link from "next/link";
import { Rating } from "@/components/venues/venue-tile";
import { mediaUrl } from "@/modules/media/limits";
import { slotLabel, wholeEuros } from "@/modules/venues/format";
import type { SearchVenue } from "@/modules/venues/venue-search.service";

interface SearchVenueRowProps {
  venue: SearchVenue;
  isSelected: boolean;
  onHover: (id: string | null) => void;
}

export function SearchVenueRow({ venue: v, isSelected, onHover }: SearchVenueRowProps) {
  return (
    <li id={`venue-${v.id}`} onMouseEnter={() => onHover(v.id)} onMouseLeave={() => onHover(null)} className={`group relative flex gap-4 p-3 -mx-3 rounded-xl transition-colors scroll-mt-32 ${isSelected ? "bg-primary-50" : "hover:bg-neutral-50"}`}>
      <div className="relative w-28 h-28 sm:w-36 shrink-0 rounded-lg overflow-hidden bg-neutral-100">
        {v.image && <Image src={mediaUrl(v.image)} alt="" fill sizes="144px" className="object-cover" />}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-baseline justify-between gap-3">
          <Link href={`/venue/${v.slug}`} className="text-base font-semibold text-neutral-950 truncate group-hover:underline underline-offset-4 after:absolute after:inset-0">
            {v.name}
          </Link>
          <Rating rating={v.rating} count={v.reviewCount} />
        </div>
        <p className="text-sm text-neutral-600 truncate">{[v.activity, v.city].filter(Boolean).join(" · ")}</p>
        <p className="hidden sm:block text-sm text-neutral-500 truncate">{v.address}</p>
        {v.hasShop && <p className="text-sm text-neutral-600">Vend des produits</p>}
        {v.nextSlot && <p className="mt-auto pt-1 text-sm font-medium text-emerald-800">{slotLabel(v.nextSlot)}</p>}
        <div className={`flex items-end justify-between gap-3 text-sm ${v.nextSlot ? "" : "mt-auto pt-1"}`}>
          <span className="text-neutral-700 tabular-nums">{v.fromCents !== null && `dès ${wholeEuros(v.fromCents)}`}</span>
          {v.nextSlot && (
            <Link href={`/book/${v.slug}`} aria-label={`Réserver chez ${v.name}`} className="btn btn-outline btn-xs relative z-10 shrink-0">
              Réserver
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}
