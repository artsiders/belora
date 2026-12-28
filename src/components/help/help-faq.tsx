"use client";

import { useState } from "react";
import { Search } from "lucide-react";

const SECTIONS = [
  {
    title: "Rendez-vous",
    questions: [
      { q: "Comment réserver ?", a: "Choisissez un salon, une ou plusieurs prestations, puis un créneau libre. Le rendez-vous est confirmé tout de suite, sans appel." },
      { q: "Puis-je annuler mon rendez-vous ?", a: "Oui, depuis « Mon compte ». Chaque salon fixe son délai d'annulation : il est indiqué avant de réserver. Si vous avez payé en ligne et que vous annulez dans ce délai, vous êtes remboursé." },
      { q: "Comment changer l'heure ou la date ?", a: "Annulez le rendez-vous puis réservez un autre créneau, ou appelez le salon." },
      { q: "J'ai un imprévu de dernière minute, que faire ?", a: "Appelez directement le salon. S'il a indiqué son numéro, vous le trouverez sur sa fiche, dans l'onglet Infos." },
    ],
  },
  {
    title: "Paiement et produits",
    questions: [
      { q: "Dois-je payer en réservant ?", a: "Pour un rendez-vous, cela dépend du salon : s'il demande un acompte, le montant s'affiche avant de confirmer et le reste se règle sur place. Sinon, vous ne payez rien en ligne. Les produits se règlent toujours au salon." },
      { q: "Les prix affichés sont-ils définitifs ?", a: "Chaque salon fixe ses prix, taxes comprises. Si vous ajoutez une prestation sur place, le total change." },
      { q: "Comment acheter un produit ?", a: "Réservez-le en ligne, puis retirez-le et payez-le au salon. Vous suivez vos commandes dans « Mon compte »." },
    ],
  },
  {
    title: "Pour les salons",
    questions: [
      { q: "Comment inscrire mon salon ?", a: "Créez votre espace pro avec le nom du salon, un e-mail et un mot de passe. Votre fiche peut apparaître en ligne une fois votre métier et votre adresse renseignés." },
      { q: "Mon salon est-il publié tout de suite ?", a: "Pour la plupart des métiers, oui. Certains demandent d'abord l'accord de notre équipe : votre espace vous le dit." },
    ],
  },
];

const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function HelpFaq() {
  const [query, setQuery] = useState("");
  const words = plain(query).split(/\s+/).filter(Boolean);
  const sections = SECTIONS.map((s) => ({ ...s, questions: s.questions.filter(({ q, a }) => words.every((w) => plain(`${q} ${a}`).includes(w))) })).filter((s) => s.questions.length > 0);

  return (
    <>
      <section className="py-14 sm:py-16 border-b border-neutral-200 text-center">
        <div className="container-belora">
          <h1 className="font-display text-3xl sm:text-4xl text-neutral-950 mb-6">Comment pouvons-nous vous aider ?</h1>
          <div className="relative max-w-md mx-auto">
            <Search className="w-4 h-4 text-neutral-500 absolute left-4 top-1/2 -translate-y-1/2" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Rechercher une question" placeholder="Annuler, payer, produit..." className="input pl-11" />
          </div>
        </div>
      </section>

      <div className="container-belora pt-10" aria-live="polite">
        <div className="max-w-3xl mx-auto space-y-10">
          {sections.map((s) => (
            <section key={s.title}>
              <h2 className="text-xl font-bold text-neutral-950 pb-3 border-b border-neutral-200">{s.title}</h2>
              <dl className="divide-y divide-neutral-200">
                {s.questions.map(({ q, a }) => (
                  <div key={q} className="py-4">
                    <dt className="text-base font-semibold text-neutral-950">{q}</dt>
                    <dd className="mt-1 text-base text-neutral-600 leading-relaxed">{a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {sections.length === 0 && <p className="text-base text-neutral-600 text-center">Aucune réponse pour « {query.trim()} ». Écrivez-nous ci-dessous.</p>}
        </div>
      </div>
    </>
  );
}
