import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { LEGAL_DOCUMENT_IDS, LEGAL_DOCUMENTS, legalBlocks, type LegalDocumentId } from "@/modules/legal/legal";
import { getCachedLegalData } from "@/modules/legal/legal.service";

/** Adresses web et e-mails cliquables. */
function Linked({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]*\w)/g).map((part, i) =>
    i % 2 === 0 ? part : (
      <a key={i} href={part.startsWith("http") ? part : `mailto:${part}`} className="text-primary-700 underline underline-offset-2 break-words">
        {part}
      </a>
    )
  );
}

async function LegalBody({ id }: { id: LegalDocumentId }) {
  await connection();
  const { settings, updatedAt } = await getCachedLegalData();
  return (
    <>
      {updatedAt && <p className="text-sm text-neutral-600">Mise à jour le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(updatedAt))}</p>}
      {legalBlocks(id, settings).map((block, i) =>
        block.type === "heading" ? (
          <h2 key={i} className="pt-6 text-xl font-bold text-neutral-950">
            {block.text}
          </h2>
        ) : block.type === "list" ? (
          <ul key={i} className="list-disc pl-5 space-y-1.5">
            {block.items.map((item, j) => (
              <li key={j}>
                <Linked text={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Linked text={block.text} />
          </p>
        )
      )}
    </>
  );
}

export function LegalPage({ id }: { id: LegalDocumentId }) {
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <MainNav />
      <main className="flex-1 container-belora py-10 sm:py-16">
        <div className="max-w-3xl">
          <h1 className="text-3xl sm:text-4xl font-bold text-neutral-950 text-balance">{LEGAL_DOCUMENTS[id].title}</h1>
          <nav aria-label="Pages légales" className="mt-4 mb-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {LEGAL_DOCUMENT_IDS.filter((d) => d !== id).map((d) => (
              <Link key={d} href={LEGAL_DOCUMENTS[d].path} className="font-semibold text-primary-700 hover:underline underline-offset-4">
                {LEGAL_DOCUMENTS[d].title}
              </Link>
            ))}
          </nav>
          <div className="space-y-4 text-base text-neutral-700 leading-relaxed">
            <Suspense fallback={<InlineSkeleton width="w-full" height="h-40" />}>
              <LegalBody id={id} />
            </Suspense>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
