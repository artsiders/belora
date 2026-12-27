import Link from "next/link";
import { ActivityCircles } from "@/components/activities/activity-circles";
import { ProductTile } from "@/components/marketplace/product-tile";
import { VenueTile } from "@/components/venues/venue-tile";
import { ArtisanSpotlight } from "./artisan-spotlight";
import { CityDirectory } from "./city-directory";
import { EditorialMarquee } from "./editorial-marquee";
import { PhilosophySection } from "./philosophy-section";
import { ReassuranceBanner } from "./reassurance-banner";
import { ResultsGallery } from "./results-gallery";
import { SanctuaryExperience } from "./sanctuary-experience";
import type { HomeData } from "@/modules/home/home.service";
import { HOME_SECTIONS, type HomeSectionId } from "@/modules/home/settings";

function Section({ title, link, children }: { title: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="container-belora py-12 sm:py-16">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h2 className="text-2xl sm:text-3xl font-bold text-neutral-950">{title}</h2>
        {link && (
          <Link href={link.href} className="shrink-0 text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Une section sans contenu réel ne s'affiche pas. */
export function HomeSection({ id, title: customTitle, data }: { id: HomeSectionId; title: string; data: HomeData }) {
  const title = customTitle || HOME_SECTIONS[id].title;
  const { settings } = data;
  switch (id) {
    case "activities":
      if (data.activities.length === 0) return null;
      return (
        <section className="border-b border-neutral-200/80 py-6 sm:py-7">
          <div className="container-belora">
          {title && <h2 className="mb-4 text-xl sm:text-2xl font-bold text-neutral-950">{title}</h2>}
          <ActivityCircles
            activeSlug="all"
            withProducts={data.productTotal > 0}
            items={[{ slug: "all", name: "Tout", href: "/search", icon: "all" }, ...data.activities.map((a) => ({ slug: a.slug, name: a.name, icon: a.icon, href: `/category/${a.slug}` }))]}
          />
          </div>
        </section>
      );
    case "philosophy":
      return <PhilosophySection title={title} {...settings.philosophy} />;
    case "marquee":
      return settings.marquee.length > 0 ? <EditorialMarquee items={settings.marquee} /> : null;
    case "simplicity":
      return <ReassuranceBanner title={title} {...settings.simplicity} />;
    case "experience":
      return <SanctuaryExperience title={title} {...settings.experience} featured={data.featured} totals={data.totals} />;
    case "team":
      return data.team.length > 0 ? <ArtisanSpotlight title={title} {...settings.team} artisans={data.team} /> : null;
    case "gallery":
      return data.gallery.length > 0 ? <ResultsGallery title={title} {...settings.gallery} items={data.gallery} /> : null;
    case "venues":
      if (data.venues.length === 0) return null;
      return (
        <Section title={title} link={{ href: "/search", label: "Tous les salons" }}>
          {/* Téléphone : une rangée à faire glisser, pour ne pas repousser la suite très loin */}
          <ul className="-mx-5 px-5 scroll-px-5 flex snap-x overflow-x-auto no-scrollbar max-sm:*:w-3/4 max-sm:*:shrink-0 max-sm:*:snap-start sm:mx-0 sm:px-0 sm:grid sm:overflow-visible sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-7">
            {data.venues.map((v) => (
              <VenueTile key={v.slug} venue={v} />
            ))}
          </ul>
        </Section>
      );
    case "products":
      if (data.products.length === 0) return null;
      return (
        <div className="bg-neutral-50 border-y border-neutral-200">
          <Section title={title} link={{ href: "/products", label: data.productTotal > data.products.length ? `Voir les ${data.productTotal} produits` : "Tous les produits" }}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-7">
              {data.products.map((p) => (
                <ProductTile key={p.id} product={p} />
              ))}
            </ul>
          </Section>
        </div>
      );
    case "steps":
      if (settings.steps.length === 0) return null;
      return (
        <Section title={title}>
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none gap-6">
            {settings.steps.map((s, i) => (
              <li key={i} className="pt-4 border-t-2 border-primary-600">
                <h3 className="text-base font-semibold text-neutral-950">
                  {i + 1}. {s.title}
                </h3>
                {s.text && <p className="mt-1 text-sm text-neutral-600">{s.text}</p>}
              </li>
            ))}
          </ol>
        </Section>
      );
    case "cities":
      if (data.cities.length === 0) return null;
      return <CityDirectory title={title} accent={settings.cities.accent} cities={data.cities} />;
    case "pro":
      return (
        <section className="container-belora py-8 sm:py-10">
          <div className="p-6 sm:p-8 rounded-xl bg-primary-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <h2 className="text-xl font-bold">{title}</h2>
              {settings.proText && <p className="mt-1 text-sm text-white/80">{settings.proText}</p>}
            </div>
            <Link href="/pro" className="btn btn-on-photo shrink-0">
              Découvrir l&apos;espace pro
            </Link>
          </div>
        </section>
      );
  }
}
