"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccess, useEstablishment } from "@/contexts/pro-establishment-context";
import { pageNeed } from "@/modules/pro/access";

/** Dit clairement à un collaborateur ce qui ne lui est pas ouvert, au lieu d'afficher des erreurs de chargement. */
export function VenueAccess({ children }: { children: React.ReactNode }) {
  const need = pageNeed(usePathname());
  const { currentEstablishment, hasNoEstablishment, isLoading } = useEstablishment();
  const { can } = useAccess();

  if (hasNoEstablishment) {
    return (
      <Notice
        title="Votre compte n'est relié à aucun établissement"
        text="Si vous travaillez dans un établissement, demandez à son gérant de vous ajouter à l'équipe."
        href="/account"
        action="Aller à mon compte"
      />
    );
  }
  if (need && isLoading) return <div className="flex-1" aria-busy="true" />;
  if (need && currentEstablishment && !can(need)) {
    return (
      <Notice
        title="Cette page ne vous est pas ouverte"
        text={need === "MANAGER" ? "Elle est réservée au gérant de l'établissement." : "Demandez au gérant de vous donner cet accès."}
        href="/pro/agenda"
        action="Aller à l'agenda"
      />
    );
  }
  return children;
}

function Notice({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-bold text-neutral-950">{title}</h1>
      <p className="max-w-md text-base text-neutral-600">{text}</p>
      <Link href={href} className="btn btn-outline">
        {action}
      </Link>
    </div>
  );
}
