import { CityCard } from "@/components/cards";
import { plural } from "@/modules/venues/format";
import type { HomeData } from "@/modules/home/home.service";
import { AccentTitle } from "./accent-title";

export function CityDirectory({ title, accent, cities }: { title: string; accent: string; cities: HomeData["cities"] }) {
  return (
    <section className="section bg-white border-b border-primary-200/80" aria-labelledby="cities-heading">
      <div className="container-belora">
        <h2 id="cities-heading" className="section-title mb-8">
          <AccentTitle title={title} accent={accent} />
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {cities.map((c) => (
            <CityCard key={c.name} city={{ name: c.name, count: plural(c.venueCount, "salon") }} />
          ))}
        </div>
      </div>
    </section>
  );
}
