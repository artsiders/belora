import { Suspense } from "react";
import { mediaUrl } from "@/modules/media/limits";
import { shareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { db } from "@/lib/db";
import { getPublicShop } from "@/modules/shop/shop.service";
import { ShopClient } from "./shop-client";

interface ShopPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ShopPageProps): Promise<Metadata> {
  await connection();
  const shop = await getPublicShop((await params).slug);
  if (!shop) return { title: "Boutique", robots: { index: false } };
  return {
    title: `Boutique ${shop.venue.name}`,
    description: shop.settings.intro || `Réservez les produits de ${shop.venue.name} en ligne et récupérez-les au salon.`,
    ...shareMetadata(shop.products[0]?.images[0] && mediaUrl(shop.products[0].images[0])),
  };
}

export default function ShopPage({ params }: ShopPageProps) {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="container mx-auto px-4 py-10" aria-busy="true">
              <div className="h-9 w-64 rounded-lg bg-neutral-100 animate-pulse" />
            </div>
          }
        >
          <ShopContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function ShopContent({ params }: ShopPageProps) {
  await connection(); // stock et réglages lus à chaque visite
  const { slug } = await params;
  const shop = await getPublicShop(slug);
  if (shop) return <ShopClient initialShop={shop} />;

  const venue = await db.venue.findUnique({ where: { slug: slug.toLowerCase().trim() }, select: { name: true, slug: true } });
  if (!venue) notFound();
  return (
    <div className="container mx-auto px-4 py-20 max-w-xl text-center space-y-4">
      <h1 className="text-2xl font-bold text-neutral-950">La boutique de {venue.name} est fermée pour le moment</h1>
      <p className="text-base text-neutral-600">Vous pouvez toujours prendre rendez-vous et acheter les produits sur place.</p>
      <Link href={`/venue/${venue.slug}`} className="btn btn-primary">
        Voir la fiche du salon
      </Link>
    </div>
  );
}
