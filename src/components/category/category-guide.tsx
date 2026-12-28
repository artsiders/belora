import Link from "next/link";
import { venueWords } from "@/modules/health/health";
import type { CategoryText } from "@/lib/data/categories";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

export function CategoryGuide({ guide, activity }: { guide: CategoryText["guide"]; activity: CategoryPageData["activity"] }) {
  return (
    <section className="py-12 sm:py-16 bg-neutral-50/60 border-b border-primary-200/80" aria-labelledby="guide-heading">
      <div className="container-belora">
        <div className="mb-7 sm:mb-9 pb-4 border-b border-neutral-200/80">
          <h2 id="guide-heading" className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
            Guide pratique, <span className="text-primary-600">{guide.title}</span>
          </h2>
          <p className="mt-1 text-sm sm:text-base text-neutral-600">{guide.intro}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
          {guide.sections.map((s, i) => (
            <div key={s.title}>
              <span className="block mb-2 text-2xl sm:text-3xl font-bold text-primary-600" aria-hidden>
                0{i + 1}
              </span>
              <h3 className="mb-2 text-base sm:text-lg font-bold text-neutral-950 leading-snug">{s.title}</h3>
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">{s.content}</p>
            </div>
          ))}
        </div>
        <div className="mt-9 pt-5 border-t border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            {activity.isHealth ? (
              <>
                <h3 className="text-sm sm:text-base font-bold text-neutral-950">En cas d&apos;urgence</h3>
                <p className="text-sm text-neutral-600">N&apos;attendez pas un rendez-vous : appelez le 15 ou le 112.</p>
              </>
            ) : (
              <>
            <h3 className="text-sm sm:text-base font-bold text-neutral-950">Des avis de clients</h3>
            <p className="text-sm text-neutral-600">Un avis ne peut être laissé qu&apos;après un rendez-vous dans le salon.</p>
              </>
            )}
          </div>
          <Link href={`/search?category=${activity.slug}`} className="text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
            Comparer les {venueWords(activity.isHealth).venues}
          </Link>
        </div>
      </div>
    </section>
  );
}
