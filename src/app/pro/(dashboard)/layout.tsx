import React, { Suspense } from "react";
import { DashboardHeader } from "@/components/pro-dashboard/header/dashboard-header";
import { VenueAccess } from "@/components/pro-dashboard/venue-access";
import { EstablishmentProvider } from "@/contexts/pro-establishment-context";
import { CompleteProfileBanner } from "@/components/pro-dashboard/onboarding/complete-profile-banner";
import { SubscriptionBanner } from "@/components/pro-dashboard/subscription/subscription-banner";
import { EmailVerificationBanner } from "@/components/auth/email-verification-banner";

export const metadata = {
  title: "Prestalinea Pro - Espace de Gestion",
  description: "Logiciel d'agenda, caisse et relation client pour salons et instituts.",
};

export default function ProDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <EstablishmentProvider>
      <div className="h-dvh flex flex-col overflow-hidden bg-neutral-100/60 text-neutral-900 antialiased">
        {/* Header Permanent Pro */}
        <DashboardHeader />
        <Suspense fallback={null}>
          <CompleteProfileBanner />
        </Suspense>
        <SubscriptionBanner />
        <EmailVerificationBanner className="mx-4 mt-3 sm:mx-6 shrink-0" />

        {/* Main Content Area */}
        {/* Hauteur restante sous l'en-tête : chaque page gère son propre défilement */}
        <main className="flex-1 min-h-0 flex flex-col overflow-x-hidden overflow-y-auto">
          <VenueAccess>{children}</VenueAccess>
        </main>
      </div>
    </EstablishmentProvider>
  );
}
