import { Suspense } from "react";
import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { MainNav } from "@/components/layout/main-nav";
import { OrderClient } from "./order-client";

export const metadata: Metadata = {
  title: "Ma commande",
  // Lien personnel : ni indexé, ni transmis aux sites visités ensuite
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <MainNav />
      <main className="flex-1 container mx-auto px-4 py-10 sm:py-14">
        <Suspense fallback={<div className="max-w-2xl mx-auto h-9 rounded-lg bg-neutral-100 animate-pulse" />}>
          {params.then(({ token }) => (
            <OrderClient token={token} />
          ))}
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
