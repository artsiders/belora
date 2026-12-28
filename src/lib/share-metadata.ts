import type { Metadata } from "next";

const SHARE_WIDTH = 1200;

/**
 * Aperçu affiché quand un lien est partagé (WhatsApp, Facebook, SMS...).
 * L'image passe par l'optimiseur : les applications ignorent les photos trop lourdes.
 * Le titre et la description sont repris de ceux de la page.
 */
export function shareMetadata(image?: string | null): Pick<Metadata, "openGraph" | "twitter"> {
  const images = image
    ? [{ url: `/_next/image?url=${encodeURIComponent(image)}&w=${SHARE_WIDTH}&q=75` }]
    : [{ url: "/images/share.jpg", width: SHARE_WIDTH, height: 630, alt: "Prestalinea" }];
  return {
    openGraph: { type: "website", siteName: "Prestalinea", locale: "fr_FR", images },
    twitter: { card: "summary_large_image", images },
  };
}
