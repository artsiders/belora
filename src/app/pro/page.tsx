import { Suspense } from "react";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { ProAgendaDemo } from "@/components/pro/landing/pro-agenda-demo";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { getCachedProDemo, getCachedProNetwork } from "@/modules/home/home.cache";
import { ProAgendaSection, ProLanding } from "./pro-landing";

export default function ProPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900 selection:bg-primary-100 selection:text-primary-900">
      <MainNav />
      <ProLanding
        network={
          <Suspense fallback={<InlineSkeleton width="w-40" height="h-10" />}>
            <Network />
          </Suspense>
        }
        demo={
          <Suspense
            fallback={
              <ProAgendaSection>
                <div aria-busy="true" className="h-110 rounded-xl border border-neutral-200/90 bg-white" />
              </ProAgendaSection>
            }
          >
            <Demo />
          </Suspense>
        }
      />
      <Footer />
    </div>
  );
}

async function Network() {
  await connection();
  const network = await getCachedProNetwork().catch((err) => {
    console.error("Chiffres de la page pro indisponibles :", err);
    return null;
  });
  const [title, text] = network?.venues
    ? [
        `${network.venues} ${network.venues > 1 ? "salons" : "salon"} en ligne`,
        network.cities > 1 ? `Dans ${network.cities} villes` : "Visibles dans la recherche",
      ]
    : ["Aucun boîtier à installer", "Ordinateur, tablette ou téléphone"];
  return (
    <>
      <strong className="block text-white font-semibold">{title}</strong>
      <span className="text-neutral-400 text-sm">{text}</span>
    </>
  );
}

async function Demo() {
  await connection();
  const demo = await getCachedProDemo().catch((err) => {
    console.error("Exemple d'agenda indisponible :", err);
    return null;
  });
  return demo && (
    <ProAgendaSection>
      <ProAgendaDemo demo={demo} />
    </ProAgendaSection>
  );
}
