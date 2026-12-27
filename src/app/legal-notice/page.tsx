import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS } from "@/modules/legal/legal";

export const metadata: Metadata = { title: `${LEGAL_DOCUMENTS.notice.title} | Prestalinea` };

export default function LegalNoticePage() {
  return <LegalPage id="notice" />;
}
