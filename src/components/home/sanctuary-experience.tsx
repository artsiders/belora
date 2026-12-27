import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Rating } from "@/components/venues/venue-tile";
import { mediaUrl } from "@/modules/media/limits";
import { plural } from "@/modules/venues/format";
import type { HomeData } from "@/modules/home/home.service";
import { AccentTitle, type SectionText } from "./accent-title";

interface SanctuaryExperienceProps extends SectionText {
  items: { title: string; text: string }[];
  /** Le salon le mieux noté, avec sa vraie photo. */
  featured: HomeData["featured"];
  totals: HomeData["totals"];
}

export function SanctuaryExperience({ title, accent, text, items, featured, totals }: SanctuaryExperienceProps) {
  return (
    <section className="section bg-white border-b border-primary-200/80" aria-labelledby="experience-heading">
      <div className="container-belora">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Colonne Gauche : Manifeste & 3 engagements purs */}
          <div className="lg:col-span-6">
            <h2 id="experience-heading" className="text-2xl sm:text-3xl lg:text-4xl font-bold text-neutral-950 mb-3 text-balance">
              <AccentTitle title={title} accent={accent} />
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed font-normal mb-8 max-w-xl">
              {text}
            </p>

            {/* 3 Engagements épurés avec fine numérotation */}
            <div className="space-y-5 mb-8">
              {items.map((pillar, i) => (
                <div
                  key={i}
                  className="flex items-start gap-4 pb-5 border-b border-primary-200/70 last:border-b-0 last:pb-0"
                >
                  <span className="text-base font-bold text-primary-600 shrink-0 pt-0.5">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 mb-1">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-neutral-600 leading-relaxed font-normal">
                      {pillar.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Link
              href="/about"
              className="btn btn-primary btn-lg"
            >
              <span>Nos engagements</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Colonne Droite : Composition architecturale en arches (Variante Sanctuaire) */}
          <div className="lg:col-span-6 relative">
            <div className="grid grid-cols-12 gap-3 sm:gap-4 items-end">
              {/* Arche Principale Photographique (Gauche) */}
              <Link
                href={featured ? `/venue/${featured.slug}` : "/search"}
                className="group col-span-8 relative aspect-4/5 rounded-b-xl overflow-hidden bg-neutral-200 border border-primary-200/80 shadow-sm block cursor-pointer"
              >
                <Image
                  src={featured?.image ? mediaUrl(featured.image) : "/images/sanctuaries/sanctuary-architecture.jpg"}
                  alt=""
                  fill
                  sizes="(max-width: 1024px) 70vw, 30vw"
                  className="object-cover"
                />

                {/* Voile d'ombrage discret et cartouche sobre */}
                <div
                  className="absolute inset-0 bg-neutral-950/15 group-hover:bg-transparent transition-colors duration-300"
                  aria-hidden="true"
                />

                {featured && (
                  <div className="absolute bottom-3 inset-x-3 p-3 rounded-md bg-white/95 backdrop-blur-xs border border-primary-200/80 text-neutral-900 shadow-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-neutral-950 truncate group-hover:text-primary-600 transition-colors">{featured.name}</h3>
                      <p className="text-sm text-neutral-500 truncate">{[featured.activity, featured.city].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Rating rating={featured.rating} count={featured.reviewCount} />
                  </div>
                )}
              </Link>

              {/* Formes décoratives Arches en variante (Droite) */}
              <div className="col-span-4 flex flex-col gap-3 sm:gap-4 justify-end">
                {/* Arche supérieure Terracotta douce avec promesse */}
                <div className="h-44 sm:h-76 rounded-b-xl bg-primary-700 p-3.5 sm:p-4 flex flex-col justify-center text-center text-white shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/80 mx-auto mb-2" />
                  <p className="text-sm font-semibold leading-snug">
                    {plural(totals.venues, "salon")} dans {plural(totals.cities, "ville")}
                  </p>
                </div>

                {/* Arche inférieure Olive avec forme arrondie horizontale */}
                <div className="h-28 sm:h-36 rounded-r-xl bg-secondary-900 shadow-2xs flex items-center justify-center text-white text-center p-2">
                  <span className="text-sm font-bold tracking-wider uppercase">{totals.products > 0 ? plural(totals.products, "produit") : "Réservation 24h/24"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
