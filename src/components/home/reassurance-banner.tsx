import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ShieldCheck, ShoppingBag, Smartphone } from "lucide-react";
import { AccentTitle, type SectionText } from "./accent-title";

const ICONS = [Smartphone, ShieldCheck, ShoppingBag];

export function ReassuranceBanner({ title, accent, text, items }: SectionText & { items: { title: string; text: string }[] }) {
  return (
    <section className="relative overflow-hidden bg-secondary-950 text-white py-14 sm:py-20 border-b border-primary-800">
      <div className="container-belora relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Colonne Gauche : Titre et bouton d'action */}
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-2xl sm:text-4xl font-semibold text-neutral-50 leading-tight">
              <AccentTitle title={title} accent={accent} className="block text-neutral-200 font-bold" />
            </h2>

            <p className="text-sm sm:text-base text-white/80 leading-relaxed font-normal max-w-md pt-1">
              {text}
            </p>

            <div className="pt-2">
              <Link
                href="/search"
                className="btn btn-primary btn-lg rounded-xl"
              >
                <span>Découvrir tous les salons</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Colonne Milieu : 3 engagements avec icônes fines circulaires */}
          <div className="lg:col-span-4 space-y-6">
            {items.map((item, i) => {
              const Icon = ICONS[i % ICONS.length];
              return (
                <div key={i} className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full border border-gray-600/70 flex items-center justify-center shrink-0 text-white">
                    <Icon className="w-5 h-5" strokeWidth={1.4} aria-hidden />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-white">{item.title}</h3>
                    <p className="text-sm text-white/80 font-normal">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Colonne Droite : Formes décoratives en arches parcourues par une seule image continue */}
          <div className="hidden lg:flex lg:col-span-3 justify-end items-end self-end lg:-mb-20 relative">
            <div className="relative w-80 xl:w-96 h-80 xl:h-96 flex items-end gap-2.5">
              {/* Arche 1 : Gauche (Haute) */}
              <div className="relative w-[155px] xl:w-[187px] h-80 xl:h-96 rounded-t-3xl rounded-b-none overflow-hidden border border-white/15 shadow-2xl shrink-0 bg-neutral-900">
                <div className="absolute bottom-0 left-0 w-80 xl:w-96 h-80 xl:h-96">
                  <Image
                    src="/images/heroes/reassurance-salon.jpg"
                    alt=""
                    fill
                    sizes="(max-width: 1280px) 320px, 384px"
                    className="object-cover object-center"
                  />
                </div>
              </div>

              {/* Arche 2 : Droite (Basse) - Le décalage négatif garantit la parfaite continuité de l'image */}
              <div className="relative w-[155px] xl:w-[187px] h-60 xl:h-72 rounded-t-3xl rounded-b-none overflow-hidden border border-white/15 shadow-2xl shrink-0 bg-neutral-900">
                <div className="absolute bottom-0 -left-[165px] xl:-left-[197px] w-80 xl:w-96 h-80 xl:h-96">
                  <Image
                    src="/images/heroes/reassurance-salon.jpg"
                    alt=""
                    fill
                    sizes="(max-width: 1280px) 320px, 384px"
                    className="object-cover object-center"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}