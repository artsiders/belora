"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CityCard } from "@/components/cards";
import { venueWords } from "@/modules/health/health";
import { mediaUrl } from "@/modules/media/limits";
import { plural } from "@/modules/venues/format";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

const SHOWN = 8;

export function CategoryCities({ activity, cities }: Pick<CategoryPageData, "activity" | "cities">) {
  const [showAll, setShowAll] = useState(false);
  if (cities.length === 0) return null;
  return (
    <section className="py-10 sm:py-14 bg-white border-y border-primary-200/80" aria-labelledby="cities-heading">
      <div className="container-belora">
        <h2 id="cities-heading" className="mb-7 sm:mb-9 text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
          Trouver un {venueWords(activity.isHealth).venue} <span className="text-primary-600">dans votre ville</span>
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-8">
          {(showAll ? cities : cities.slice(0, SHOWN)).map((c) => (
            <CityCard key={c.name} city={{ name: c.name, count: plural(c.venueCount, venueWords(activity.isHealth).venue), image: c.image ? mediaUrl(c.image) : undefined }} categorySlug={activity.slug} />
          ))}
        </div>
        {cities.length > SHOWN && (
          <div className="mt-10 flex justify-center">
            <button type="button" onClick={() => setShowAll(!showAll)} className="btn btn-secondary">
              {showAll ? "Réduire la liste" : `Voir les ${cities.length} villes`}
              {showAll ? <ChevronUp className="w-4 h-4" aria-hidden /> : <ChevronDown className="w-4 h-4" aria-hidden />}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
