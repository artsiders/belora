import { cache, Suspense } from "react";
import { shareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { cancellationLabel, InfoPanel, ProductsPanel, ReviewsPanel, ServicesPanel, TeamPanel } from "@/components/venues/venue-panels";
import { VenueTabs, type VenueTab } from "@/components/venues/venue-tabs";
import { Rating } from "@/components/venues/venue-tile";
import { capitalize, HEALTH_SECTORS, venueWords, type HealthDetails } from "@/modules/health/health";
import { mediaUrl } from "@/modules/media/limits";
import { getPublicShop } from "@/modules/shop/shop.service";
import { slotLabel, wholeEuros } from "@/modules/venues/format";
import { getVenuePage, type VenuePage as VenuePageData } from "@/modules/venues/venue-page.service";

interface VenuePageProps {
  params: Promise<{ slug: string }>;
}

/** Une seule lecture par visite, partagée avec les métadonnées. */
const loadVenue = cache(async (slug: string) => getVenuePage(slug));

export async function generateMetadata({ params }: VenuePageProps): Promise<Metadata> {
  await connection();
  const venue = await loadVenue((await params).slug);
  if (!venue) return { title: "Établissement introuvable", robots: { index: false } };
  return {
    title: [venue.name, venue.activity?.name, venue.city].filter(Boolean).join(", "),
    description: venue.tagline || venue.description?.slice(0, 160) || `Prenez rendez-vous chez ${venue.name}, à ${venue.city}.`,
    ...shareMetadata(venue.images[0] && mediaUrl(venue.images[0])),
  };
}

export default function VenuePage({ params }: VenuePageProps) {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="container-belora py-6 space-y-6" aria-busy="true">
              <div className="h-5 w-48 rounded bg-neutral-100 animate-pulse" />
              <div className="h-9 w-72 max-w-full rounded-lg bg-neutral-100 animate-pulse" />
            </div>
          }
        >
          <VenueContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function VenueContent({ params }: VenuePageProps) {
  await connection(); // fiche, créneaux et stock lus à chaque visite
  const { slug } = await params;
  const [venue, shop] = await Promise.all([loadVenue(slug), getPublicShop(slug)]);
  if (!venue) notFound();

  const hasShop = shop && shop.settings.showOnVenuePage && shop.products.length > 0;
  const serviceCount = venue.categories.reduce((acc, c) => acc + c.services.length, 0);
  // Un onglet vide ne s'affiche pas
  const tabs: VenueTab[] = [
    { id: "prestations", label: capitalize(venueWords(venue.isHealth).services), count: serviceCount || undefined, content: <ServicesPanel venue={venue} /> },
    ...(hasShop ? [{ id: "produits", label: "Produits", count: shop.products.length, content: <ProductsPanel shop={shop} city={venue.city} /> }] : []),
    ...(venue.staff.length ? [{ id: "equipe", label: "Équipe", count: venue.staff.length, content: <TeamPanel staff={venue.staff} /> }] : []),
    ...(venue.reviewCount ? [{ id: "avis", label: "Avis", count: venue.reviewCount, content: <ReviewsPanel reviews={venue.reviews} /> }] : []),
    { id: "infos", label: "Infos", content: <InfoPanel venue={venue} /> },
  ];

  return (
    <>
      <div className="container-belora pt-5 pb-28 lg:pb-16">
        <nav aria-label="Fil d'Ariane" className="mb-4 flex items-center gap-2 text-sm text-neutral-500">
          {venue.activity && (
            <>
              <Link href={`/search?category=${venue.activity.slug}`} className="hover:text-neutral-950">
                {venue.activity.name}
              </Link>
              <span aria-hidden>/</span>
            </>
          )}
          <Link href={`/search?location=${encodeURIComponent(venue.city)}`} className="hover:text-neutral-950">
            {venue.city}
          </Link>
        </nav>

        <header className="mb-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950">{venue.name}</h1>
            <Rating rating={venue.rating} count={venue.reviewCount} />
          </div>
          {venue.tagline && <p className="mt-1 text-base text-neutral-700">{venue.tagline}</p>}
          {venue.health && <p className="mt-1 text-sm text-neutral-700">{healthSummary(venue.health)}</p>}
          <p className="mt-1 text-sm text-neutral-500">{venue.address}</p>
        </header>

        <Gallery images={venue.images} name={venue.name} />

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-10 lg:gap-14 items-start">
          <VenueTabs tabs={tabs} />
          <aside className="hidden lg:block sticky top-32 mt-4 p-6 rounded-xl border border-neutral-200 space-y-5">
            <BookingSummary venue={venue} />
          </aside>
        </div>
      </div>

      {/* Sur téléphone, la réservation reste toujours à portée de pouce */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-neutral-200 px-5 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0 text-sm">
          {venue.fromCents !== null && <p className="font-bold text-neutral-950 tabular-nums">dès {wholeEuros(venue.fromCents)}</p>}
          {venue.nextSlot && <p className="text-emerald-800 truncate">{slotLabel(venue.nextSlot)}</p>}
        </div>
        <BookingAction venue={venue} />
      </div>
    </>
  );
}

const healthSummary = (h: HealthDetails) => [h.sector && HEALTH_SECTORS[h.sector], h.vitaleCard && "Carte Vitale acceptée"].filter(Boolean).join(" · ");

/** Une grande photo, puis une ou deux à côté. */
function Gallery({ images, name }: { images: string[]; name: string }) {
  const shown = images.slice(0, 3);
  if (shown.length === 0) return null;
  const many = shown.length > 1;
  return (
    <div className={`grid gap-2 h-56 sm:h-88 rounded-xl overflow-hidden ${many ? "md:grid-cols-3" : ""} ${shown.length > 2 ? "md:grid-rows-2" : ""}`}>
      {shown.map((id, i) => (
        <div key={id} className={`relative bg-neutral-100 ${i === 0 ? `${many ? "md:col-span-2" : ""} ${shown.length > 2 ? "md:row-span-2" : ""}` : "hidden md:block"}`}>
          <Image src={mediaUrl(id)} alt={i === 0 ? name : `${name}, photo ${i + 1}`} fill priority={i === 0} sizes={i === 0 ? "(max-width: 768px) 100vw, 66vw" : "33vw"} className="object-cover" />
        </div>
      ))}
    </div>
  );
}

function BookingAction({ venue, block }: { venue: VenuePageData; block?: boolean }) {
  const className = `btn btn-primary shrink-0 ${block ? "btn-block" : ""}`;
  if (venue.onlineBookingEnabled) {
    return (
      <Link href={`/book/${venue.slug}`} className={className}>
        Prendre rendez-vous
      </Link>
    );
  }
  return venue.phone ? (
    <a href={`tel:${venue.phone.replace(/\s/g, "")}`} className={className}>
      Appeler {venueWords(venue.isHealth).theVenue}
    </a>
  ) : null;
}

function BookingSummary({ venue }: { venue: VenuePageData }) {
  return (
    <>
      {venue.fromCents !== null && (
        <p className="text-sm text-neutral-600">
          dès <span className="text-2xl font-bold text-neutral-950 tabular-nums">{wholeEuros(venue.fromCents)}</span>
        </p>
      )}
      {venue.nextSlot && (
        <p className="text-sm text-neutral-600">
          Prochain créneau
          <span className="block text-base font-semibold text-emerald-800">{slotLabel(venue.nextSlot)}</span>
        </p>
      )}
      <BookingAction venue={venue} block />
      {venue.onlineBookingEnabled && !venue.isHealth && (
        <Link href={`/book/${venue.slug}?gift=true`} className="btn btn-outline btn-block">
          Offrir une prestation
        </Link>
      )}
      <p className="text-sm text-neutral-600">Annulation : {cancellationLabel(venue.cancellationDelayHours).toLowerCase()}</p>
    </>
  );
}
