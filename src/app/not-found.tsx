import Link from "next/link";
import { MainNav } from "@/components/layout/main-nav";
import { Footer } from "@/components/layout/footer";
import { ArrowLeft, Search, Compass } from "lucide-react";

export default function NotFound() {
  const popularCategories = [
    { label: "Coiffure", href: "/category/hair" },
    { label: "Soins du visage", href: "/category/facial" },
    { label: "Massage et spa", href: "/category/massage" },
    { label: "Barbier", href: "/category/barber" },
    { label: "Onglerie", href: "/category/nails" },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900 selection:bg-primary-100 selection:text-primary-900">
      <MainNav />

      <main className="flex-1 flex flex-col items-center justify-center py-20 px-4 sm:px-6">
        <div className="max-w-2xl w-full text-center">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl text-neutral-950 mb-5 leading-tight text-balance">
            Cette page n’existe pas.
          </h1>

          <p className="text-sm sm:text-base text-neutral-600 max-w-lg mx-auto mb-10 leading-relaxed font-normal text-pretty">
            L’adresse est peut-être incomplète, ou la page a été déplacée.
          </p>

          {/* Recherche rapide */}
          <form
            action="/search"
            method="GET"
            className="flex items-center gap-2 max-w-md mx-auto mb-10 p-1.5 rounded-xl bg-primary-50/10 border border-primary-300 shadow-2xs"
          >
            <div className="pl-3 text-neutral-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              name="q"
              placeholder="Salon, prestation, ville..."
              className="flex-1 bg-transparent border-0 py-1.5 px-2 text-sm sm:text-base text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
            />
            <button type="submit" className="btn btn-primary btn-xs sm:btn-sm">
              Chercher
            </button>
          </form>

          {/* Liens rapides d'action */}
          <div className="flex flex-wrap items-center justify-center gap-3 mb-12">
            <Link href="/" className="btn btn-primary btn-sm inline-flex items-center gap-2">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour à l’accueil</span>
            </Link>

            <Link href="/search" className="btn btn-outline btn-sm inline-flex items-center gap-2">
              <Compass className="w-3.5 h-3.5" />
              <span>Voir les salons</span>
            </Link>
          </div>

          {/* Raccourcis univers */}
          <div className="pt-8 border-t border-primary-200/80">
            <p className="text-sm text-neutral-500 uppercase tracking-wider font-semibold mb-3">
              Prestations
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {popularCategories.map((cat) => (
                <Link
                  key={cat.label}
                  href={cat.href}
                  className="px-3 py-1.5 rounded-[var(--radius-pill)] text-sm font-medium text-neutral-700 bg-primary-50/10 hover:bg-neutral-200/70 border border-primary-300/80 transition-colors"
                >
                  {cat.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
