import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { HeroCentered } from "@/components/home/hero-centered";
import { HomeSection } from "@/components/home/home-sections";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { getCachedHomeData } from "@/modules/home/home.cache";
import type { HomeData } from "@/modules/home/home.service";

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1 pb-6">
        <Suspense
          fallback={
            <div aria-busy="true">
              <HeroCentered />
              <div className="h-38 border-b border-neutral-200/80" />
            </div>
          }
        >
          <HomeContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function HomeContent() {
  await connection(); // créneaux et produits du moment, gardés une minute
  let data: HomeData;
  let hasProducts: boolean;
  try {
    data = await getCachedHomeData();
    hasProducts = data.productTotal > 0;
  } catch (err) {
    console.error("Accueil indisponible :", err);
    return (
      <div className="container-belora py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-neutral-950">L&apos;accueil ne s&apos;affiche pas correctement</h1>
        <p className="text-base text-neutral-600">Réessayez dans un instant.</p>
        <Link href="/" className="btn btn-primary">
          Réessayer
        </Link>
      </div>
    );
  }
  const { settings } = data;
  return (
    <>
      <HeroCentered title={settings.heroTitle} activities={data.activities} cities={data.cities.map((c) => c.name)} withProducts={settings.productSearch && hasProducts} />
      {settings.sections.filter((s) => s.enabled).map((s) => (
        <HomeSection key={s.id} id={s.id} title={s.title} data={data} />
      ))}
    </>
  );
}
