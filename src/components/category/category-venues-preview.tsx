import Link from "next/link";
import { VenueTile } from "@/components/venues/venue-tile";
import { venueWords } from "@/modules/health/health";
import { plural } from "@/modules/venues/format";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

export function CategoryVenuesPreview({ data }: { data: CategoryPageData }) {
  if (data.venues.length === 0) return null;
  const { venues: total } = data.stats;
  const words = venueWords(data.activity.isHealth);
  return (
    <section className="container-belora py-10 sm:py-14" aria-labelledby="venues-heading">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h2 id="venues-heading" className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
          Les {words.venues}
        </h2>
        <Link href={`/search?category=${data.activity.slug}`} className="shrink-0 text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
          Voir {total > 1 ? `les ${plural(total, words.venue)}` : words.theVenue}
        </Link>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-7">
        {data.venues.map((v) => (
          <VenueTile key={v.id} venue={v} />
        ))}
      </ul>
    </section>
  );
}
