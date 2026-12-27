import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { sellsProducts } from "@/modules/home/home.cache";
import { SearchClient } from "./search-client";

export const metadata: Metadata = {
  title: "Trouver un salon",
  description: "Comparez les salons, leurs tarifs et leurs avis, puis réservez un créneau libre en ligne.",
};

export default function SearchPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1">
        <Suspense>
          <Search />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function Search() {
  await connection();
  return <SearchClient withProducts={await sellsProducts()} />;
}
