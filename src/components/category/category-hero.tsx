import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SearchBar } from "@/components/search/search-bar";
import { capitalize, venueWords } from "@/modules/health/health";
import type { CategoryText } from "@/lib/data/categories";
import { plural } from "@/modules/venues/format";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

/** « 3 salons à Paris, Lyon et Lille », d'après la base. */
function availability({ activity, stats, cities }: CategoryPageData) {
  const { venue } = venueWords(activity.isHealth);
  if (stats.venues === 0) return `Aucun ${venue} pour le moment. Les premiers arrivent bientôt.`;
  const names = cities.slice(0, 3).map((c) => c.name);
  const rest = cities.length - names.length;
  const where = rest > 0 ? `${names.join(", ")} et ${rest > 1 ? `${rest} autres villes` : "une autre ville"}` : new Intl.ListFormat("fr-FR").format(names);
  return `${plural(stats.venues, venue)} à ${where}. Choisissez votre créneau, réservez en ligne.`;
}

export function CategoryHero({ text, data }: { text: CategoryText; data: CategoryPageData }) {
  const { activity, cities } = data;
  return (
    <section className="relative w-full bg-neutral-950 py-7 sm:py-10">
      <div className="absolute inset-0 z-0">
        <Image src={text.heroImage} alt="" fill priority sizes="100vw" className="object-cover object-center" />
        <div className="absolute inset-0 bg-black/65 pointer-events-none" />
      </div>
      <div className="container-belora relative z-20 flex flex-col items-start gap-7 sm:gap-10">
        <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-sm sm:text-base text-white/80">
          <Link href="/" className="hover:text-white transition-colors">
            Accueil
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-white/40" aria-hidden />
          <Link href="/search" className="hover:text-white transition-colors">
            {capitalize(venueWords(activity.isHealth).venues)}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-white/40" aria-hidden />
          <span className="text-white font-medium">{activity.name}</span>
        </nav>

        <div className="w-full max-w-xl lg:max-w-2xl bg-secondary-950/70 backdrop-blur-sm rounded-2xl p-4 sm:p-6">
          <h1 className="mb-2 text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white leading-snug">
            {text.titlePrefix} <span className="text-primary-300">{text.titleHighlight}</span>
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">{availability(data)}</p>
        </div>

        <SearchBar surface="photo" keep={{ category: activity.slug }} cities={cities.map((c) => c.name)} placeholder={text.searchPlaceholder} />
      </div>
    </section>
  );
}
