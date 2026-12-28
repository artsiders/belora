import { cache, Suspense } from "react";
import { shareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { getBookingVenue } from "@/modules/venues/booking-page.service";
import { BookClient } from "./book-client";

interface BookPageProps {
  params: Promise<{ venueSlug: string }>;
}

const loadVenue = cache(getBookingVenue);

export async function generateMetadata({ params }: BookPageProps): Promise<Metadata> {
  await connection();
  const venue = await loadVenue((await params).venueSlug);
  return { title: venue ? venue.isHealth ? `Rendez-vous : ${venue.name}` : `Réserver chez ${venue.name}` : "Établissement introuvable", robots: { index: false }, ...shareMetadata(venue?.image) };
}

export default function BookPage({ params }: BookPageProps) {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900 selection:bg-primary-100 selection:text-primary-900">
      <MainNav />
      <main className="flex-1">
        <Suspense
          fallback={
            <div aria-busy="true">
              <div className="h-36 bg-primary-500" />
              <div className="container-belora py-8">
                <div className="h-72 rounded-2xl bg-neutral-100 animate-pulse" />
              </div>
            </div>
          }
        >
          <BookContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function BookContent({ params }: BookPageProps) {
  await connection(); // prestations, règles et créneaux lus à chaque visite
  const venue = await loadVenue((await params).venueSlug);
  if (!venue) notFound();
  if (!venue.onlineBookingEnabled || venue.services.length === 0) {
    return (
      <div className="container-belora py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-neutral-950">{venue.name} ne prend pas de rendez-vous en ligne pour le moment</h1>
        <p className="text-base text-neutral-600">{venue.phone ? `Appelez le salon au ${venue.phone}.` : "Contactez directement le salon."}</p>
        <Link href={`/venue/${venue.slug}`} className="btn btn-primary">
          Voir le salon
        </Link>
      </div>
    );
  }
  return <BookClient venue={venue} />;
}
