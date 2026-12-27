import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { mediaUrl } from "@/modules/media/limits";
import { ratingLabel, slotLabel, wholeEuros } from "@/modules/venues/format";
import type { VenueSummary } from "@/modules/venues/venue-summary";

export function Rating({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null) return null;
  return (
    <span className="shrink-0 inline-flex items-center gap-1 text-sm text-neutral-950 tabular-nums" aria-label={`Note ${ratingLabel(rating)} sur 5, ${count} avis`}>
      <Star className="w-3.5 h-3.5 fill-primary-600 text-primary-600" aria-hidden />
      {ratingLabel(rating)}
      <span className="text-neutral-500">({count})</span>
    </span>
  );
}

export function VenueTile({ venue: v }: { venue: VenueSummary }) {
  return (
    <li className="group relative">
      <div className="relative aspect-3/2 rounded-lg overflow-hidden bg-neutral-100">
        {v.image && <Image src={mediaUrl(v.image)} alt="" fill sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw" className="object-cover" />}
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-3">
        <Link href={`/venue/${v.slug}`} className="text-base font-semibold text-neutral-950 truncate group-hover:underline underline-offset-4 after:absolute after:inset-0">
          {v.name}
        </Link>
        <Rating rating={v.rating} count={v.reviewCount} />
      </div>
      <p className="text-sm text-neutral-500 truncate">{[v.activity, v.city].filter(Boolean).join(" · ")}</p>
      <p className="mt-1 flex justify-between gap-3 text-sm">
        <span className="text-emerald-800 font-medium">{v.nextSlot ? slotLabel(v.nextSlot) : ""}</span>
        {v.fromCents !== null && <span className="text-neutral-700 tabular-nums">dès {wholeEuros(v.fromCents)}</span>}
      </p>
    </li>
  );
}
