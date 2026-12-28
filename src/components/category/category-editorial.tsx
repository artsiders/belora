import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { capitalize, venueWords } from "@/modules/health/health";
import type { CategoryText } from "@/lib/data/categories";
import { plural, ratingLabel, wholeEuros } from "@/modules/venues/format";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

/** Trois repères chiffrés, uniquement quand la base a de quoi les calculer. */
function keyFigures({ activity, stats, services }: CategoryPageData) {
  const words = venueWords(activity.isHealth);
  return [
    stats.venues > 0 && { value: String(stats.venues), title: capitalize(stats.venues > 1 ? words.venues : words.venue), text: `Dans ${plural(stats.cities, "ville")}` },
    stats.fromCents !== null && services.length > 0 && { value: `Dès ${wholeEuros(stats.fromCents)}`, title: plural(stats.services, words.service), text: `Tarifs fixés par chaque ${words.venue}` },
    stats.rating !== null && { value: `${ratingLabel(stats.rating)}/5`, title: "Note moyenne", text: `Sur ${stats.reviews} avis` },
  ].filter((f) => f !== false);
}

export function CategoryEditorial({ text, data }: { text: CategoryText; data: CategoryPageData }) {
  const { story } = text;
  const { activity, services } = data;
  const figures = keyFigures(data);
  const words = venueWords(activity.isHealth);
  const half = Math.ceil(services.length / 2);
  const columns = [services.slice(0, half), services.slice(half)].filter((c) => c.length > 0);
  return (
    <>
      <section className="py-12 sm:py-16 bg-neutral-50 border-b border-primary-200/80" aria-labelledby="editorial-story-heading">
        <div className="container-belora grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7">
            <h2 id="editorial-story-heading" className="mb-3 text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950 leading-tight">
              {story.title} <span className="block sm:inline text-primary-600">{story.highlight}</span>
            </h2>
            <p className="mb-3 text-sm sm:text-base text-neutral-700 leading-relaxed font-medium">{story.lead}</p>
            <p className="mb-5 text-sm sm:text-base text-neutral-600 leading-relaxed">{story.text}</p>
            {figures.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 pt-4 border-t border-primary-200/70">
                {figures.map((f) => (
                  <div key={f.title} className="flex flex-col">
                    <dt className="order-2 text-sm sm:text-base font-bold text-neutral-950 leading-snug">{f.title}</dt>
                    <dd className="order-1 mb-1 text-2xl font-bold text-primary-600 tabular-nums">{f.value}</dd>
                    <dd className="order-3 text-sm text-neutral-600">{f.text}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="lg:col-span-5 relative w-full aspect-square rounded-3xl overflow-hidden shadow-xl bg-neutral-200">
            <Image src={story.image} alt="" fill sizes="(max-width: 1024px) 100vw, 540px" className="object-cover" />
          </div>
        </div>
      </section>

      {services.length > 0 && (
        <section className="py-12 sm:py-16 bg-white border-b border-primary-200/80" aria-labelledby="services-heading">
          <div className="container-belora">
            <h2 id="services-heading" className="mb-7 sm:mb-9 pb-4 border-b border-neutral-100 text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
              Les {words.services}, <span className="text-primary-600">proposées par les {words.venues}</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 lg:gap-x-14">
              {columns.map((column, i) => (
                <ul key={i} className={`divide-y divide-neutral-100 ${i > 0 ? "border-t border-neutral-100 md:border-t-0" : ""}`}>
                  {column.map((s) => (
                    <li key={s.name}>
                      <Link href={`/search?category=${activity.slug}&q=${encodeURIComponent(s.name)}`} className="group flex items-center justify-between gap-4 py-3">
                        <span className="min-w-0">
                          <span className="block text-sm sm:text-base font-medium text-neutral-950 group-hover:text-primary-600 transition-colors">{s.name}</span>
                          <span className="block text-sm text-neutral-500">{plural(s.venueCount, words.venue)}</span>
                        </span>
                        <span className="shrink-0 flex items-center gap-2.5 text-sm font-semibold text-neutral-900 tabular-nums">
                          dès {wholeEuros(s.fromCents)}
                          <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-primary-600 transition-colors" aria-hidden />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
