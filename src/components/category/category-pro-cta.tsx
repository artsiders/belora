import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck, ReceiptText, ShieldCheck, ShoppingBag } from "lucide-react";
import { venueWords } from "@/modules/health/health";

const BENEFITS = [
  { icon: CalendarCheck, title: "Réservations 24h/24", text: "Vos clients voient vos vrais créneaux et réservent seuls." },
  { icon: ReceiptText, title: "Agenda et caisse", text: "Rendez-vous, tickets et fichier clients au même endroit." },
  { icon: ShoppingBag, title: "Boutique en ligne", text: "Vos produits se réservent en ligne et se règlent au salon." },
];

const HEALTH_BENEFITS = [
  { icon: CalendarCheck, title: "Réservations 24h/24", text: "Vos patients voient vos vrais créneaux et réservent seuls." },
  { icon: ReceiptText, title: "Aucune commission", text: "Vous payez votre abonnement, et rien sur vos consultations." },
  { icon: ShieldCheck, title: "Sans dossier médical", text: "Seuls les rendez-vous et les coordonnées sont enregistrés." },
];

export function CategoryProCta({ image, isHealth }: { image: string; isHealth?: boolean }) {
  const words = venueWords(isHealth);
  return (
    <section className="relative overflow-hidden bg-secondary-950 text-white py-14 sm:py-20" aria-labelledby="pro-cta-heading">
      {/* Visuel d'ambiance plein écran en arrière-plan immersif */}
      <div className="absolute inset-0 z-0">
        <Image
          src={image}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center"
        />
        {/* Aplat solide sombre pour contraste et lisibilité sans dégradé */}
        <div className="absolute inset-0 bg-linear-to-r from-secondary-950/90 via-secondary-950/90 to-transparent" />
      </div>

      <div className="container-belora relative z-10">
        <div className="max-w-2xl">
          <h2
            id="pro-cta-heading"
            className="text-xl sm:text-3xl lg:text-4xl font-bold text-neutral-50 leading-tight mb-3"
          >
            Vous êtes du métier ? <span className="block text-primary-300">Ouvrez votre page sur Prestalinea.</span>
          </h2>

          <p className="text-sm sm:text-base text-neutral-200/90 leading-relaxed font-normal mb-6">
            Présentez votre {words.venue}, vos {words.services} et votre équipe, et recevez vos rendez-vous en ligne.
          </p>

          {/* 3 piliers d'engagement en ligne aérée avec séparateur minimal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 pt-5 border-t border-white/15 mb-6">
            {(isHealth ? HEALTH_BENEFITS : BENEFITS).map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex flex-col">
                <div className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-white mb-2">
                  <Icon className="w-4 h-4" strokeWidth={1.5} aria-hidden />
                </div>
                <h3 className="text-sm sm:text-base font-semibold text-white mb-0.5">{title}</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>

          <Link href="/pro" className="btn btn-primary btn-lg">
            Découvrir l&apos;espace pro
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
