import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GalleryCard, type GalleryCardData } from "@/components/cards";
import { SectionHeader } from "@/components/ui/section-header";
import { AccentTitle, type SectionText } from "./accent-title";

export function ResultsGallery({ title, accent, text, items }: SectionText & { items: GalleryCardData[] }) {
  return (
    <section className="section bg-white border-b border-primary-200/80" aria-labelledby="gallery-heading">
      <div className="container-belora">
        <SectionHeader
          title={<AccentTitle title={title} accent={accent} />}
          subtitle={text}
          action={
            <Link href="/search" className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-wider uppercase text-neutral-700 hover:text-primary-600 transition-colors">
              <span>Explorer les salons</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          }
          id="gallery-heading"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((item) => (
            <GalleryCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
