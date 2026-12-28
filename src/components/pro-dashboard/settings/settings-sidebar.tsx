"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Building2,
  Clock,
  CreditCard,
  MessageSquare,
  HelpCircle,
  BadgeEuro,
  ShoppingBag,
  Store,
} from "lucide-react";
import { useEstablishment } from "@/contexts/pro-establishment-context";

export function SettingsSidebar() {
  const pathname = usePathname();
  const isHealth = useEstablishment().currentEstablishment?.isHealth;

  const isServicesActive = pathname === "/pro/settings/services" || pathname === "/pro/settings";
  const isEstablishmentActive = pathname === "/pro/settings/establishment";
  const isTeamActive = pathname === "/pro/settings/team";
  const isProductsActive = pathname === "/pro/settings/products";
  const isShopActive = pathname === "/pro/settings/shop";
  const isCashActive = pathname === "/pro/settings/cash-register";
  const isNotificationsActive = pathname === "/pro/settings/notifications";
  const isSubscriptionActive = pathname === "/pro/settings/subscription";

  return (
    <aside className="w-full lg:w-72 bg-white border-b lg:border-b-0 lg:border-e border-neutral-200/90 flex flex-col shrink-0 lg:overflow-y-auto custom-scrollbar select-none">
      <div className="hidden lg:block p-4 border-b border-neutral-200/80">
        <h2 className="text-sm font-bold text-neutral-950 uppercase tracking-wider">
          Réglages
        </h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Votre établissement, votre équipe, votre caisse
        </p>
      </div>

      <nav aria-label="Réglages" className="p-2 lg:p-3 flex lg:block gap-1 lg:space-y-1 overflow-x-auto whitespace-nowrap text-sm font-semibold">
        <Link
          href="/pro/settings/services"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isServicesActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>{isHealth ? "Consultations" : "Gestion des prestations"}</span>
        </Link>

        <Link
          href="/pro/settings/establishment"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isEstablishmentActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>Paramètres Établissement</span>
        </Link>

        <Link
          href="/pro/settings/team"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isTeamActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          <span>Gestion Temps de Travail</span>
        </Link>

        {!isHealth && (
          <>
        <Link
          href="/pro/settings/products"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isProductsActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>Produits et stock</span>
        </Link>

        <Link
          href="/pro/settings/shop"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isShopActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <Store className="w-4 h-4 shrink-0" />
          <span>Boutique en ligne</span>
        </Link>
          </>
        )}

        <Link
          href="/pro/settings/cash-register"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isCashActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>Paramètres Caisse</span>
        </Link>

        <Link
          href="/pro/settings/notifications"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isNotificationsActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>SMS & E-mails</span>
        </Link>

        <Link
          href="/pro/settings/subscription"
          className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
            isSubscriptionActive
              ? "bg-primary-600 text-white shadow-2xs font-bold"
              : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
          }`}
        >
          <BadgeEuro className="w-4 h-4 shrink-0" />
          <span>Abonnement</span>
        </Link>
      </nav>

      {/* Bouton Centre d'aide en bas (Style Planity) */}
      <div className="hidden lg:block p-4 mt-auto border-t border-neutral-200/80 bg-neutral-50/50">
        <Link
          href="/help"
          target="_blank"
          className="btn btn-outline btn-sm w-full flex items-center justify-center gap-2 text-neutral-800"
        >
          <HelpCircle className="w-4 h-4 text-neutral-600" />
          <span>Centre d&apos;aide Prestalinea Pro</span>
        </Link>
      </div>
    </aside>
  );
}
