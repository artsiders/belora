import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS } from "@/modules/legal/legal";

export const metadata: Metadata = { title: `${LEGAL_DOCUMENTS.privacy.title} | Prestalinea` };

export default function PrivacyPage() {
  return <LegalPage id="privacy" />;
}
