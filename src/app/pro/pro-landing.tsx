"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ProPricingSection } from "@/components/pro/landing/pro-pricing-section";
import { usePublicPricing } from "@/components/billing/billing-queries";
import { commissionDetails } from "@/modules/billing/format";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ShieldCheck,
  Store,
  ShoppingBag,
  X,
  Clock,
} from "lucide-react";

/** Cadre de la démonstration d'agenda. */
export function ProAgendaSection({ children }: { children: React.ReactNode }) {
  return (
    <section id="agenda-demo" className="py-12 sm:py-16 lg:py-20 bg-neutral-50/60 border-b border-primary-200/80" aria-labelledby="agenda-heading">
      <div className="container-belora">
        <div className="mb-8 sm:mb-10 pb-4 border-b border-neutral-200/80">
          <h2 id="agenda-heading" className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950">
            Un agenda clair, <span className="text-primary-600">lisible d’un coup d’œil.</span>
          </h2>
          <p className="mt-1 text-sm sm:text-base text-neutral-600">Une colonne par collaborateur, avec la prestation, l’horaire et le prix.</p>
        </div>
        {children}
      </div>
    </section>
  );
}

interface ProLandingProps {
  /** Chiffres réels du réseau, chargés par le serveur. */
  network: React.ReactNode;
  /** Journée d'exemple ; absente si l'administration la masque. */
  demo: React.ReactNode;
}

export function ProLanding({ network, demo }: ProLandingProps) {
  const { data: pricing, isLoading: isPricingLoading, isError, refetch: refetchPricing } = usePublicPricing();
  const hasPricingError = isError || Boolean((pricing as { error?: string } | undefined)?.error);
  const commission = pricing?.commission;
  const trialDays = commission?.defaultTrialDays ?? null;
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const plans = pricing?.plans ?? [];
  const reminders = plans.some((p) => p.includesSmsReminders) ? "e-mail et SMS" : "e-mail";

  const PRO_PILLARS = [
    {
      icon: CalendarDays,
      number: "01",
      title: "Un planning pour chacun",
      description:
        "Vue jour et semaine par collaborateur et par cabine. Le temps de pose et les horaires de chacun sont pris en compte.",
    },
    {
      icon: ShieldCheck,
      number: "02",
      title: "Moins de rendez-vous oubliés",
      description: `Un rappel part par ${reminders} avant chaque rendez-vous, et vous fixez le délai d'annulation.`,
    },
    {
      icon: Store,
      number: "03",
      title: "Une vitrine en ligne",
      description:
        "Votre salon apparaît dans la recherche avec vos prestations, vos tarifs, votre équipe et les avis laissés après un rendez-vous.",
    },
    {
      icon: ShoppingBag,
      number: "04",
      title: "Vos produits en vente",
      description:
        "Le client réserve en ligne, puis retire et règle au salon. La commande rejoint le ticket de caisse et le stock se met à jour.",
    },
  ];

  const COMPARISONS = [
    {
      topic: "Prise de rendez-vous",
      traditional: "Le téléphone sonne pendant les soins, et personne ne répond le soir",
      belora: "Vos clients réservent seuls un créneau libre, à toute heure",
    },
    {
      topic: "Fichier clients",
      traditional: "Des fiches éparpillées, difficiles à retrouver",
      belora: "Coordonnées, visites et notes techniques au même endroit",
    },
    {
      topic: "Fin de journée",
      traditional: "Les tickets à additionner à la main",
      belora: "Le total du jour, par moyen de paiement",
    },
    {
      topic: "Suivi en déplacement",
      traditional: "Le carnet reste au salon",
      belora: "Le même agenda sur ordinateur, tablette et téléphone",
    },
  ];

  const FAQS: { id?: string; question: string; answer: string }[] = [
    {
      question: "Puis-je importer mes clients depuis mon ancien logiciel ?",
      answer:
        "Oui, depuis un fichier Excel (.xlsx) ou CSV, jusqu'à 5 000 lignes à la fois. Vous vérifiez les colonnes et les doublons avant d'enregistrer. Vos clients importés sont reconnus comme des habitués, pas comme de nouveaux clients.",
    },
    {
      id: "commission",
      question: "Comment fonctionne la commission ?",
      answer: commission
        ? commissionDetails(commission).join(" ")
        : "Le détail s'affiche avec les tarifs, ci-dessus.",
    },
    {
      question: "Puis-je changer de forfait ?",
      answer: pricing?.selfServiceBilling
        ? "Oui, à tout moment depuis votre espace. La différence de prix est calculée au prorata."
        : "Oui, sur simple demande à notre équipe : nous l'activons pour vous.",
    },
    {
      question: "Puis-je demander un acompte ?",
      answer: pricing?.onlineDeposits
        ? "Oui. Vous choisissez un acompte, la totalité ou rien, pour toutes vos prestations ou certaines seulement. Le client paie en réservant et règle le reste au salon."
        : "Pas encore : le paiement en ligne n'est pas ouvert. Vos rendez-vous sont confirmés directement et réglés au salon.",
    },
    {
      question: "De quel matériel ai-je besoin ?",
      answer:
        "D'un ordinateur, d'une tablette ou d'un téléphone avec un navigateur récent. Il n'y a ni boîtier ni logiciel à installer.",
    },
    {
      question: "Faut-il une carte bancaire pour commencer ?",
      answer: `Non. Vous créez votre espace sans carte bancaire${
        trialDays ? ` et profitez de ${trialDays} jours d'essai` : ""
      }. ${
        pricing?.selfServiceBilling
          ? "Avant la fin de l'essai, choisissez votre forfait dans votre espace pour"
          : "Avant la fin de l'essai, écrivez-nous pour activer votre forfait et"
      } continuer à recevoir des réservations en ligne. Nous vous prévenons par e-mail avant la fin.`,
    },
  ];

  return (
      <main className="flex-1">
        {/* =========================================================================
            1. HERO IMMERSIF ÉDITORIAL PRO (Inspiré de CategoryHero)
            ========================================================================= */}
        <section className="relative w-full overflow-hidden bg-neutral-950 py-14 sm:py-20 lg:py-24 text-white select-none">
          {/* Visuel d'ambiance plein écran avec masque sombre sobre */}
          <div className="absolute inset-0 z-0">
            <Image
              src="/images/pro/pro-hero.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-center opacity-45"
            />
            <div className="absolute inset-0 bg-neutral-950/75 pointer-events-none" />
          </div>

          <div className="container-belora relative z-10 flex flex-col items-start gap-8">
            {/* Fil d'Ariane & Eyebrow sobre */}
            <div className="flex items-center gap-2 text-sm text-neutral-300">
              <Link href="/" className="hover:text-white transition-colors">
                Accueil
              </Link>
              <span>/</span>
              <span className="text-primary-300 font-semibold">Prestalinea Pro</span>
            </div>

            {/* Titre et Manifeste Éditorial */}
            <div className="max-w-3xl space-y-4">
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal leading-tight text-balance text-white">
                Agenda, caisse et réservations,{" "}
                <span className="text-primary-300 font-normal">
                  au même endroit.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-neutral-200/95 leading-relaxed font-normal max-w-2xl text-pretty">
                Vos clients réservent en ligne. Vous suivez la journée de votre équipe, vous encaissez et vous vendez vos produits.
              </p>
            </div>

            {/* Boutons d'action modernes */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/register?role=pro"
                className="btn btn-primary btn-lg inline-flex items-center gap-2 shadow-sm"
              >
                <span>Créer mon espace pro</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                href="#pricing"
                className="btn btn-outline btn-lg text-white border-white/25 hover:bg-white/10 hover:text-white transition-colors"
              >
                <span>Voir les tarifs</span>
              </Link>
            </div>

            {/* Bandeau de 3 réassurances clés en bas de Hero */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 mt-4 border-t border-white/15 w-full text-sm text-neutral-200">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-primary-200">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </div>
                <div>
                  <strong className="block text-white font-semibold">
                    {commission?.mode === "DISABLED" ? "Aucune commission" : "0 % sur vos habitués"}
                  </strong>
                  <span className="text-neutral-400 text-sm">
                    {isPricingLoading ? (
                      <InlineSkeleton width="w-40" height="h-4" />
                    ) : commission?.mode === "ALL_MARKETPLACE" ? (
                      "Via votre propre lien de réservation"
                    ) : (
                      "Commission sur les seuls nouveaux clients"
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-primary-200">
                  <Clock className="w-4.5 h-4.5" />
                </div>
                <div>
                  <strong className="block text-white font-semibold">{trialDays ? `${trialDays} jours d'essai` : "Sans engagement"}</strong>
                  <span className="text-neutral-400 text-sm">{trialDays ? "Sans carte bancaire" : "En formule mensuelle"}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-primary-200">
                  <Store className="w-4.5 h-4.5" />
                </div>
                <div>
                  {network}
                </div>
              </div>
            </div>
          </div>
        </section>

        {demo}

        {/* =========================================================================
            3. TARIFS TRANSPARENTS SANS ENGAGEMENT
            ========================================================================= */}
        <ProPricingSection
          pricing={pricing}
          isLoading={isPricingLoading}
          hasError={hasPricingError}
          onRetry={() => refetchPricing()}
          onShowCommission={() => setOpenFaq(FAQS.findIndex((f) => f.id === "commission"))}
        />

        {/* =========================================================================
            4. LES 4 PILIERS PRESTALINEA PRO (Inspiration CategoryEditorial)
            ========================================================================= */}
        <section
          className="py-12 sm:py-16 lg:py-20 bg-neutral-50/60 border-b border-primary-200/80"
          aria-labelledby="pillars-heading"
        >
          <div className="container-belora">
            {/* En-tête standardisé */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10 pb-4 border-b border-neutral-200/80">
              <div>
                <h2
                  id="pillars-heading"
                  className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950"
                >
                  Ce que vous faites{" "}
                  <span className="text-primary-600 font-bold">
                    avec Prestalinea Pro.
                  </span>
                </h2>
                <p className="mt-1 text-sm sm:text-base text-neutral-600 font-normal">
                  Ce que vous saisissez une fois sert partout.
                </p>
              </div>
            </div>

            {/* 4 Piliers aérés : zéro boîte encadrée artificielle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {PRO_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div key={pillar.number} className="flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-12 h-12 rounded-xl bg-white border border-neutral-200/80 flex items-center justify-center text-primary-600">
                          <Icon className="w-5 h-5 stroke-[1.75]" />
                        </div>
                        <span className="text-2xl font-bold num text-neutral-300">
                          {pillar.number}
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-neutral-950 mb-2 leading-snug">
                        {pillar.title}
                      </h3>

                      <p className="text-sm text-neutral-600 leading-relaxed font-normal">
                        {pillar.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* =========================================================================
            5. COMPARATIF DEUX VISIONS DU MÉTIER (Épuré & Typographique)
            ========================================================================= */}
        <section
          className="py-12 sm:py-16 lg:py-20 bg-white border-b border-primary-200/80"
          aria-labelledby="comparison-heading"
        >
          <div className="container-belora">
            {/* En-tête standardisé */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10 pb-4 border-b border-neutral-200/80">
              <div>
                <h2
                  id="comparison-heading"
                  className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950"
                >
                  Moins de gestion,{" "}
                  <span className="text-primary-600 font-bold">
                    plus de temps pour vos clients.
                  </span>
                </h2>
                <p className="mt-1 text-sm sm:text-base text-neutral-600 font-normal">
                  Ce qui change quand le carnet et le téléphone ne font plus tout.
                </p>
              </div>

            </div>

            {/* Tableau comparatif moderne et aéré */}
            <div className="rounded-xl border border-neutral-200/90 bg-white overflow-hidden shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-neutral-200/80">
                {/* Colonne Gauche : Anciens logiciels & annuaires */}
                <div className="md:col-span-6 p-6 sm:p-8 space-y-6 bg-neutral-50/40">
                  <div className="flex items-center gap-2 pb-4 border-b border-neutral-200/80">
                    <div className="w-8 h-8 rounded-full bg-neutral-200/70 text-neutral-600 flex items-center justify-center shrink-0">
                      <X className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-neutral-800">
                        Carnet et téléphone
                      </h3>
                      <p className="text-sm text-neutral-500">
                        Tout repose sur vous
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-5">
                    {COMPARISONS.map((comp, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-sm text-neutral-600">
                        <X className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-neutral-700 font-medium">
                            {comp.topic}
                          </strong>
                          <span className="text-sm text-neutral-500 mt-0.5 block">
                            {comp.traditional}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Colonne Droite : Le standard Prestalinea Pro */}
                <div className="md:col-span-6 p-6 sm:p-8 space-y-6 bg-white">
                  <div className="flex items-center gap-2 pb-4 border-b border-primary-200/80">
                    <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-neutral-950">
                        Avec Prestalinea Pro
                      </h3>
                      <p className="text-sm text-primary-700 font-medium">
                        Tout est au même endroit
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-5">
                    {COMPARISONS.map((comp, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-sm text-neutral-900">
                        <Check className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-neutral-950 font-semibold">
                            {comp.topic}
                          </strong>
                          <span className="text-sm text-primary-800 font-medium mt-0.5 block">
                            {comp.belora}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            6. FAQ ARTISANS & GÉRANTS
            ========================================================================= */}
        <section
          className="py-12 sm:py-16 lg:py-20 bg-neutral-50/60 border-b border-primary-200/80"
          aria-labelledby="faq-heading"
        >
          <div className="container-belora">
            {/* En-tête standardisé */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10 pb-4 border-b border-neutral-200/80">
              <div>
                <h2
                  id="faq-heading"
                  className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-950"
                >
                  Vos questions{" "}
                  <span className="text-primary-600 font-bold">
                    avant de commencer.
                  </span>
                </h2>
                <p className="mt-1 text-sm sm:text-base text-neutral-600 font-normal">
                  Une autre question ?{" "}
                  <Link href="/help" className="font-semibold text-primary-700 hover:underline underline-offset-4">
                    Écrivez-nous
                  </Link>
                </p>
              </div>
            </div>

            {/* Accordéon FAQ épuré avec cartes rounded-xl */}
            <div className="max-w-3xl mx-auto space-y-3.5">
              {FAQS.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={faq.question}
                    id={faq.id}
                    className="scroll-mt-24 rounded-xl border border-neutral-200/80 bg-white overflow-hidden transition-all shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : index)}
                      className="w-full p-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                      aria-expanded={isOpen}
                    >
                      <span className="text-sm sm:text-base font-bold text-neutral-950">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform duration-300 ${
                          isOpen ? "rotate-180 text-primary-600" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 pt-1 text-sm sm:text-base text-neutral-600 leading-relaxed font-normal border-t border-neutral-100">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* =========================================================================
            7. APPEL À L'ACTION IMMERSIF (Inspiré de CategoryProCta)
            ========================================================================= */}
        <section
          className="relative overflow-hidden bg-secondary-950 text-white py-14 sm:py-20 select-none"
          aria-labelledby="final-pro-cta-heading"
        >
          {/* Visuel d'ambiance plein écran en arrière-plan immersif */}
          <div className="absolute inset-0 z-0">
            <Image
              src="/images/heroes/hero-hair.jpg"
              alt=""
              fill
              sizes="100vw"
              className="object-cover object-center opacity-40"
            />
            {/* Aplat solide sombre pour contraste et lisibilité sans dégradé */}
            <div className="absolute inset-0 bg-neutral-950/80 pointer-events-none" />
          </div>

          <div className="container-belora relative z-10">
            <div className="max-w-2xl">
              <h2
                id="final-pro-cta-heading"
                className="font-display text-2xl sm:text-3xl lg:text-4xl font-normal text-neutral-50 leading-tight mb-3"
              >
                Vous tenez un salon ou un institut ?{" "}
                <span className="block text-primary-300 font-normal">
                  Créez votre espace en quelques minutes.
                </span>
              </h2>

              <p className="text-sm sm:text-base text-neutral-200/90 leading-relaxed font-normal mb-6">
                Il suffit du nom de votre salon, d’un e-mail et d’un mot de passe.
              </p>

              {/* Boutons d'action finaux */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <Link
                  href="/register?role=pro"
                  className="btn btn-primary btn-lg inline-flex items-center justify-center gap-2 shadow-lg"
                >
                  <span>Créer mon espace pro</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/login"
                  className="btn btn-outline btn-lg text-white border-white/25 hover:bg-white/10 hover:text-white transition-colors inline-flex items-center justify-center"
                >
                  <span>Se connecter</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
  );
}
