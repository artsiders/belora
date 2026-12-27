import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { HelpFaq } from "@/components/help/help-faq";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";

export const metadata: Metadata = { title: "Aide" };

export default function HelpPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900 selection:bg-primary-100 selection:text-primary-900">
      <MainNav />
      <main className="flex-1 pb-20">
        <HelpFaq />
        <section className="container-belora pt-12">
          <div className="max-w-3xl mx-auto p-6 sm:p-8 rounded-xl border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-neutral-950">Vous n’avez pas trouvé votre réponse ?</h2>
            <a href="mailto:contact@prestalinea.com" className="btn btn-outline shrink-0 gap-2">
              <Mail className="w-4 h-4" aria-hidden />
              Nous écrire
            </a>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
