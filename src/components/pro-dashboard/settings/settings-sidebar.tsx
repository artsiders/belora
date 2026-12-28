"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeEuro, Building2, Calendar, Clock, CreditCard, HelpCircle, MessageSquare, ShoppingBag, Store } from "lucide-react";
import { useAccess, useEstablishment } from "@/contexts/pro-establishment-context";
import { pageNeed } from "@/modules/pro/access";

const LINKS = [
  { href: "/pro/settings/services", label: "Gestion des prestations", healthLabel: "Consultations", icon: Calendar },
  { href: "/pro/settings/establishment", label: "Paramètres Établissement", icon: Building2 },
  { href: "/pro/settings/team", label: "Gestion Temps de Travail", icon: Clock },
  { href: "/pro/settings/products", label: "Produits et stock", icon: ShoppingBag, isShop: true },
  { href: "/pro/settings/shop", label: "Boutique en ligne", icon: Store, isShop: true },
  { href: "/pro/settings/cash-register", label: "Paramètres Caisse", icon: CreditCard },
  { href: "/pro/settings/notifications", label: "SMS & E-mails", icon: MessageSquare },
  { href: "/pro/settings/subscription", label: "Abonnement", icon: BadgeEuro },
];

export function SettingsSidebar() {
  const pathname = usePathname();
  const isHealth = useEstablishment().currentEstablishment?.isHealth;
  const { can } = useAccess();
  const links = LINKS.filter((l) => can(pageNeed(l.href)!) && !(isHealth && l.isShop));

  return (
    <aside className="w-full lg:w-72 bg-white border-b lg:border-b-0 lg:border-e border-neutral-200/90 flex flex-col shrink-0 lg:overflow-y-auto custom-scrollbar select-none">
      <div className="hidden lg:block p-4 border-b border-neutral-200/80">
        <h2 className="text-sm font-bold text-neutral-950 uppercase tracking-wider">Réglages</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Votre établissement, votre équipe, votre caisse</p>
      </div>

      <nav aria-label="Réglages" className="p-2 lg:p-3 flex lg:block gap-1 lg:space-y-1 overflow-x-auto whitespace-nowrap text-sm font-semibold">
        {links.map(({ href, label, healthLabel, icon: Icon }) => {
          const isActive = pathname === href || (href === "/pro/settings/services" && pathname === "/pro/settings");
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`flex items-center gap-2.5 p-2.5 shrink-0 rounded-lg transition-all duration-150 ${
                isActive ? "bg-primary-600 text-white shadow-2xs font-bold" : "text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{(isHealth && healthLabel) || label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden lg:block p-4 mt-auto border-t border-neutral-200/80 bg-neutral-50/50">
        <Link href="/help" target="_blank" className="btn btn-outline btn-sm w-full flex items-center justify-center gap-2 text-neutral-800">
          <HelpCircle className="w-4 h-4 text-neutral-600" />
          <span>Centre d&apos;aide Prestalinea Pro</span>
        </Link>
      </div>
    </aside>
  );
}
