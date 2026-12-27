import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { CategorySwitcher } from "@/components/category/category-switcher";
import { getCachedHomeData } from "@/modules/home/home.cache";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { ProductsClient } from "./products-client";

export const metadata: Metadata = {
  title: "Produits des salons",
  description: "Les produits vendus par les salons Prestalinea. Réservez en ligne, retirez et réglez sur place.",
};

export default function ProductsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1">
        <Suspense fallback={<div className="h-34 border-b border-neutral-200/80" aria-busy="true" />}>
          <Circles />
        </Suspense>
        <div className="container-belora w-full py-6 sm:py-8">
        <header className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950">Produits des salons</h1>
          <p className="mt-1 text-base text-neutral-600">Réservez en ligne, puis retirez et réglez au salon.</p>
        </header>
        <Suspense>
          <ProductsClient />
        </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}

async function Circles() {
  await connection();
  const home = await getCachedHomeData().catch((err) => {
    console.error("Filtre des métiers indisponible :", err);
    return null;
  });
  return home && <CategorySwitcher activities={home.activities} currentSlug="products" withProducts />;
}
