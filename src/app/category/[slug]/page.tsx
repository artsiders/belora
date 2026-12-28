import { venueWords } from "@/modules/health/health";
import { Suspense } from "react";
import { shareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CategoryCities } from "@/components/category/category-cities";
import { CategoryEditorial } from "@/components/category/category-editorial";
import { CategoryGuide } from "@/components/category/category-guide";
import { CategoryHero } from "@/components/category/category-hero";
import { CategoryProCta } from "@/components/category/category-pro-cta";
import { CategorySwitcher } from "@/components/category/category-switcher";
import { CategoryVenuesPreview } from "@/components/category/category-venues-preview";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { CATEGORY_TEXT_SLUGS, categoryText } from "@/lib/data/categories";
import { getCachedCategoryPage, sellsProducts } from "@/modules/home/home.cache";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

/** Une adresse mal formée n'atteint ni le cache ni la base. */
const loadCategory = async (slug: string) => (/^[a-z0-9-]{1,60}$/.test(slug) ? getCachedCategoryPage(slug) : null);

export function generateStaticParams() {
  return CATEGORY_TEXT_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const data = await loadCategory(slug);
  if (!data) return { title: "Métier introuvable", robots: { index: false } };
  const cities = data.cities.slice(0, 4).map((c) => c.name).join(", ");
  return {
    title: `${data.activity.name} : réserver en ligne`,
    description: `Comparez les ${venueWords(data.activity.isHealth).venues}${cities ? ` à ${cities}` : ""}, leurs ${venueWords(data.activity.isHealth).services} et leurs tarifs, puis réservez en ligne.`,
    ...shareMetadata(categoryText(slug, data.activity.isHealth).heroImage),
  };
}

export default function CategoryPage({ params }: CategoryPageProps) {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1">
        <Suspense
          fallback={
            <div aria-busy="true">
              <div className="h-34 border-b border-neutral-200/80" />
              <div className="h-96 bg-neutral-100 animate-pulse" />
            </div>
          }
        >
          <CategoryContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

async function CategoryContent({ params }: CategoryPageProps) {
  await connection(); // salons et créneaux du moment, gardés une minute
  const { slug } = await params;
  const [data, hasProducts] = await Promise.all([loadCategory(slug), sellsProducts()]);
  if (!data) notFound();
  const text = categoryText(slug, data.activity.isHealth);
  return (
    <>
      <CategorySwitcher activities={data.activities} currentSlug={slug} withProducts={hasProducts} />
      <CategoryHero text={text} data={data} />
      <CategoryVenuesPreview data={data} />
      <CategoryCities activity={data.activity} cities={data.cities} />
      <CategoryEditorial text={text} data={data} />
      <CategoryGuide guide={text.guide} activity={data.activity} />
      <CategoryProCta image={text.proImage} isHealth={data.activity.isHealth} />
    </>
  );
}
