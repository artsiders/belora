"use client";

import Link from "next/link";
import { useEstablishment } from "@/contexts/pro-establishment-context";

/** Compte relié à aucun établissement, par exemple après un départ de l'équipe : on le dit au lieu d'afficher des erreurs. */
export function VenueAccess({ children }: { children: React.ReactNode }) {
  const { hasNoEstablishment } = useEstablishment();
  if (!hasNoEstablishment) return children;
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-bold text-neutral-950">Votre compte n&apos;est relié à aucun établissement</h1>
      <p className="max-w-md text-base text-neutral-600">
        Si vous travaillez dans un établissement, demandez à son gérant de vous ajouter à l&apos;équipe.
      </p>
      <Link href="/account" className="btn btn-outline">
        Aller à mon compte
      </Link>
    </div>
  );
}
