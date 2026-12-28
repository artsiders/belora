import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { getCachedHomeData } from "@/modules/home/home.cache";

export const metadata: Metadata = { title: "Qui sommes-nous" };

const COMMITMENTS = [
  { title: "Des avis après un vrai rendez-vous", text: "Pour laisser un avis depuis son compte, il faut avoir réservé dans le salon et y être allé." },
  { title: "Le prix avant de réserver", text: "Chaque prestation affiche son prix et sa durée. Vous voyez le total avant de confirmer." },
  { title: "Des créneaux tirés de l’agenda du salon", text: "Les horaires proposés viennent des disponibilités de l’équipe. La confirmation est immédiate." },
  { title: "Pas de paiement surprise", text: "Vous réglez au salon. Si un salon demande un acompte, vous en voyez le montant avant de confirmer." },
];

export default function AboutPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900 selection:bg-primary-100 selection:text-primary-900">
      <MainNav />
      <main className="flex-1">
        <section className="py-14 sm:py-20 border-b border-neutral-200">
          <div className="container-belora">
            <div className="max-w-3xl space-y-5">
              <h1 className="font-display text-4xl sm:text-5xl text-neutral-950 leading-tight text-balance">Réserver un soin devrait être simple.</h1>
              <p className="text-base sm:text-lg text-neutral-700 leading-relaxed text-pretty">
                Prestalinea réunit des salons de coiffure, instituts, barbiers et spas indépendants. Vous comparez, vous réservez, et vous réglez sur place.
              </p>
            </div>
          </div>
        </section>

        <section className="py-14 sm:py-20 border-b border-neutral-200 bg-neutral-50">
          <div className="container-belora grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
            <div className="relative aspect-4/3 rounded-xl overflow-hidden bg-neutral-200">
              <Image src="/images/about/about-craft.jpg" alt="" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
            </div>
            <div className="space-y-5">
              <h2 className="font-display text-3xl sm:text-4xl text-neutral-950">Un lien direct avec les salons.</h2>
              <p className="text-base text-neutral-700 leading-relaxed">
                Chaque salon tient sa fiche : ses prestations, ses prix, son équipe et ses photos. Il garde la main sur ses horaires et ses conditions.
              </p>
              <p className="text-base text-neutral-700 leading-relaxed">
                Beaucoup proposent aussi les produits qu’ils utilisent. Vous les réservez en ligne et les retirez au salon.
              </p>
              <Link href="/search" className="btn btn-primary gap-2">
                Voir les salons
                <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>

        <section className="py-14 sm:py-20">
          <div className="container-belora">
            <h2 className="font-display text-3xl sm:text-4xl text-neutral-950 mb-10">Nos engagements</h2>
            <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
              {COMMITMENTS.map((c, i) => (
                <li key={c.title} className="pt-5 border-t border-neutral-200">
                  <span className="font-display text-2xl text-primary-700" aria-hidden>
                    {i + 1}.
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-neutral-950">{c.title}</h3>
                  <p className="mt-1 text-base text-neutral-600 leading-relaxed">{c.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Suspense fallback={null}>
          <Figures />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

/** Chiffres de la base ; un chiffre à zéro ne s'affiche pas. */
async function Figures() {
  await connection();
  const totals = await getCachedHomeData().then((d) => d.totals, (err) => {
    console.error("Chiffres de la page « Qui sommes-nous » indisponibles :", err);
    return null;
  });
  if (!totals) return null;
  const figures = [
    [totals.venues, "salon"],
    [totals.cities, "ville"],
    [totals.products, "produit"],
  ].filter(([n]) => Number(n) > 0);
  if (figures.length === 0) return null;
  return (
    <section className="py-12 border-t border-neutral-200 bg-neutral-50">
      <dl className="container-belora flex flex-wrap justify-around gap-8 text-center">
        {figures.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-base text-neutral-600">
              {label}
              {Number(n) > 1 && "s"}
            </dt>
            <dd className="font-display text-4xl sm:text-5xl text-neutral-950 num">{n}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
