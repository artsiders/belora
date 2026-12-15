"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarDays,
  CreditCard,
  Users,
  Settings,
  Bell,
  ExternalLink,
  ChevronDown,
  Clock,
  Check,
  Building2,
  HelpCircle,
  LogOut,
  Shield,
  User,
  Plus,
  MapPin,
} from "lucide-react";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { NewEstablishmentModal } from "@/components/pro-dashboard/establishment/new-establishment-modal";

export function DashboardHeader() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const {
    establishments,
    currentEstablishment,
    switchEstablishment,
    isLoadingEstablishments,
  } = useEstablishment();

  const [currentTime, setCurrentTime] = useState("");
  const [salonSwitcherOpen, setSalonSwitcherOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(3);
  const [showNotifications, setShowNotifications] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isNewEstablishmentModalOpen, setIsNewEstablishmentModalOpen] = useState(false);

  const userName = session?.user?.name || "Hélène de Valois";
  const userEmail = session?.user?.email || "helene@atelierbotanique.fr";
  const userRoleLabel =
    session?.user?.role === "ADMIN" ? "Super-Admin" : "Gérante & Coloriste";
  const initials =
    userName
      .split(" ")
      .map((n) => n[0])
      .filter(Boolean)
      .join("")
      .slice(0, 2)
      .toUpperCase() || "HV";

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  const NAV_ITEMS = [
    {
      label: "Agenda",
      href: "/pro/agenda",
      icon: CalendarDays,
      active: pathname.startsWith("/pro/agenda"),
    },
    {
      label: "Caisse",
      href: "/pro/checkout",
      icon: CreditCard,
      active: pathname.startsWith("/pro/checkout"),
    },
    {
      label: "Clients",
      href: "/pro/clients",
      icon: Users,
      active: pathname.startsWith("/pro/clients"),
    },
    {
      label: "Réglages",
      href: "/pro/settings/services",
      icon: Settings,
      active: pathname.startsWith("/pro/settings"),
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-neutral-200/90 shadow-2xs select-none">
      <div className="flex items-center justify-between h-14 sm:h-16 px-4 sm:px-6 gap-2 sm:gap-6">
        {/* Section Gauche : Logo & Sélecteur d'établissement */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <Link
            href="/pro/agenda"
            className="flex items-center gap-2 group"
            aria-label="Prestalinea Pro - Accueil planning"
          >
            <Image
              src="/images/logos/prestalinea.svg"
              alt="Prestalinea"
              width={183}
              height={28}
              priority
              className="h-6 sm:h-7 w-auto object-contain"
            />
            <span className="text-sm font-bold uppercase tracking-wider text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded">
              Pro
            </span>
          </Link>

          <div className="h-5 w-px bg-neutral-200 hidden sm:block" />

          {/* Switcher d'Établissement Dynamique */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSalonSwitcherOpen(!salonSwitcherOpen)}
              className="flex items-center gap-2 text-sm sm:text-base font-semibold text-neutral-900 hover:text-primary-700 transition-colors px-2 py-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
            >
              <span className="truncate max-w-[130px] sm:max-w-[200px]">
                {isLoadingEstablishments
                  ? "Chargement..."
                  : currentEstablishment?.name || "Mon établissement"}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${
                  salonSwitcherOpen ? "rotate-180 text-primary-600" : ""
                }`}
              />
            </button>

            {salonSwitcherOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setSalonSwitcherOpen(false)}
                />
                <div className="absolute left-0 mt-1 w-72 rounded-xl border border-neutral-200 bg-white p-2 shadow-xl z-50 text-sm">
                  <div className="px-3 py-2 text-neutral-400 font-semibold border-b border-neutral-100 uppercase tracking-wider text-xs">
                    Mes Établissements ({establishments.length})
                  </div>

                  <div className="py-1 max-h-60 overflow-y-auto divide-y divide-neutral-100">
                    {establishments.map((est) => {
                      const isActive = est.id === currentEstablishment?.id;
                      return (
                        <button
                          key={est.id}
                          type="button"
                          onClick={() => {
                            switchEstablishment(est.id);
                            setSalonSwitcherOpen(false);
                          }}
                          className={`w-full text-left p-2.5 flex items-center justify-between rounded-lg transition-colors cursor-pointer my-0.5 ${
                            isActive
                              ? "bg-primary-50 text-primary-900 font-semibold"
                              : "hover:bg-neutral-50 text-neutral-800"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate text-sm font-semibold">{est.name}</p>
                            <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-normal mt-0.5">
                              <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
                              <span className="truncate">{est.city || est.address}</span>
                            </div>
                          </div>
                          {isActive && (
                            <Check className="w-4 h-4 text-primary-700 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-neutral-100 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSalonSwitcherOpen(false);
                        setIsNewEstablishmentModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-primary-700 hover:bg-primary-50/70 rounded-lg transition-colors text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ajouter un établissement</span>
                    </button>

                    {currentEstablishment?.slug && (
                      <Link
                        href={`/venue/${currentEstablishment.slug}`}
                        target="_blank"
                        className="flex items-center justify-between px-3 py-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 rounded-lg transition-colors text-xs"
                      >
                        <span>Voir la page publique</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Section Centre : Les 4 Onglets Principaux */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm sm:text-base font-semibold transition-all duration-150 ${
                  item.active
                    ? "bg-primary-600 text-white shadow-2xs"
                    : "text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Section Droite : Horloge, Notifications, Profil */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {/* Horloge en direct */}
          <div className="hidden md:flex items-center gap-1.5 text-sm text-neutral-600 font-medium bg-neutral-100/80 px-2.5 py-1 rounded-md">
            <Clock className="w-3.5 h-3.5 text-neutral-500" />
            <span className="tabular-nums font-semibold text-neutral-900">
              {currentTime || "14:37"}
            </span>
          </div>

          {/* Cloche de notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications(!showNotifications);
                setUserMenuOpen(false);
                setSalonSwitcherOpen(false);
                setUnreadNotifications(0);
              }}
              aria-label="Centre de notifications"
              className="relative p-2 rounded-lg text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary-600 text-white text-xs font-bold flex items-center justify-center leading-none">
                  {unreadNotifications}
                </span>
              )}
            </button>

            {showNotifications && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowNotifications(false)}
                />
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-neutral-200 bg-white p-3 shadow-xl z-50 text-sm">
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-100 px-2">
                    <span className="font-bold text-neutral-900">
                      Notifications du salon
                    </span>
                    <span className="text-neutral-400 text-xs">Direct</span>
                  </div>
                  <div className="divide-y divide-neutral-100">
                    <div className="py-2.5 px-2 hover:bg-neutral-50 rounded-lg">
                      <p className="font-semibold text-neutral-900">
                        Nouvelle réservation en ligne
                      </p>
                      <p className="text-neutral-600 text-xs mt-0.5">
                        Sophie Martin &bull; Grand Rituel Kobido (14h00)
                      </p>
                      <span className="text-neutral-400 text-xs mt-1 block">
                        Il y a 12 minutes &bull; Acompte 40 € perçu
                      </span>
                    </div>
                    <div className="py-2.5 px-2 hover:bg-neutral-50 rounded-lg">
                      <p className="font-semibold text-neutral-900">
                        Rappel SMS envoyé
                      </p>
                      <p className="text-neutral-600 text-xs mt-0.5">
                        Antoine Dupont confirmé pour 10h00 demain
                      </p>
                      <span className="text-neutral-400 text-xs mt-1 block">
                        Il y a 1 heure
                      </span>
                    </div>
                    <div className="py-2.5 px-2 hover:bg-neutral-50 rounded-lg">
                      <p className="font-semibold text-neutral-900">
                        Pointage équipe validé
                      </p>
                      <p className="text-neutral-600 text-xs mt-0.5">
                        Clément Roux a pointé son arrivée à 09:55
                      </p>
                      <span className="text-neutral-400 text-xs mt-1 block">
                        Ce matin
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Lien externe vers la fiche vitrine */}
          {currentEstablishment?.slug && (
            <Link
              href={`/venue/${currentEstablishment.slug}`}
              target="_blank"
              title="Consulter ma fiche en ligne sur Prestalinea"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-neutral-700 hover:text-neutral-950 hover:bg-neutral-50 text-sm font-semibold transition-colors"
            >
              <span>Fiche publique</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}

          {/* Avatar & Menu Profil Pro */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(!userMenuOpen);
                setShowNotifications(false);
                setSalonSwitcherOpen(false);
              }}
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              aria-label="Menu du profil pro"
              className="flex items-center gap-1.5 p-1 rounded-xl hover:bg-neutral-100 transition-colors cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-900 font-bold text-xs flex items-center justify-center shrink-0 border border-primary-200/60 shadow-2xs group-hover:border-primary-400 transition-colors">
                {initials}
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 hidden sm:block ${
                  userMenuOpen ? "rotate-180 text-primary-600" : ""
                }`}
              />
            </button>

            <AnimatePresence>
              {userMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setUserMenuOpen(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-neutral-200/90 bg-white p-2 shadow-xl z-50 text-sm overflow-hidden"
                  >
                    {/* Header Identité Utilisateur */}
                    <div className="p-3 bg-neutral-50/80 rounded-xl border border-neutral-200/60 mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary-100 text-primary-900 font-bold text-sm flex items-center justify-center shrink-0 border border-primary-200/70 shadow-2xs">
                          {initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-neutral-950 text-sm truncate">
                              {userName}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 truncate mt-0.5">
                            {userEmail}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-neutral-200/60 flex items-center justify-between text-xs">
                        <span className="text-neutral-500 truncate">
                          {currentEstablishment?.name || "Atelier Prestalinea"}
                        </span>
                        <span className="font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-md border border-primary-200/50 shrink-0">
                          {userRoleLabel}
                        </span>
                      </div>
                    </div>

                    {/* Liens Opérationnels & Paramètres */}
                    <div className="space-y-0.5 py-1">
                      <Link
                        href="/pro/settings/team"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors font-medium"
                      >
                        <User className="w-4 h-4 text-neutral-500 shrink-0" />
                        <div className="truncate">
                          <div>Mon profil & équipe</div>
                          <span className="text-xs text-neutral-400 font-normal block">
                            Plannings, absences et rôles
                          </span>
                        </div>
                      </Link>

                      <Link
                        href="/pro/settings/establishment"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors font-medium"
                      >
                        <Building2 className="w-4 h-4 text-neutral-500 shrink-0" />
                        <div className="truncate">
                          <div>Paramètres de l&apos;atelier</div>
                          <span className="text-xs text-neutral-400 font-normal block">
                            Horaires, coordonnées & acomptes
                          </span>
                        </div>
                      </Link>

                      <Link
                        href="/pro/settings/services"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors font-medium"
                      >
                        <CalendarDays className="w-4 h-4 text-neutral-500 shrink-0" />
                        <div className="truncate">
                          <div>Catalogue des prestations</div>
                          <span className="text-xs text-neutral-400 font-normal block">
                            Tarifs, durées & temps de pose
                          </span>
                        </div>
                      </Link>

                      {currentEstablishment?.slug && (
                        <Link
                          href={`/venue/${currentEstablishment.slug}`}
                          target="_blank"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors font-medium"
                        >
                          <div className="flex items-center gap-3 truncate">
                            <ExternalLink className="w-4 h-4 text-neutral-500 shrink-0" />
                            <div className="truncate">
                              <div>Voir ma vitrine publique</div>
                              <span className="text-xs text-neutral-400 font-normal block">
                                Page de réservation en ligne
                              </span>
                            </div>
                          </div>
                        </Link>
                      )}

                      <Link
                        href="/help"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100 transition-colors font-medium"
                      >
                        <HelpCircle className="w-4 h-4 text-neutral-500 shrink-0" />
                        <div className="truncate">
                          <div>Assistance & support Prestalinea</div>
                          <span className="text-xs text-neutral-400 font-normal block">
                            Guides pro et contact équipe
                          </span>
                        </div>
                      </Link>

                      {session?.user?.role === "ADMIN" && (
                        <Link
                          href="/admin/dashboard"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-3 px-3 py-2 rounded-lg text-amber-900 bg-amber-50/60 hover:bg-amber-100/60 transition-colors font-semibold border border-amber-200/50"
                        >
                          <Shield className="w-4 h-4 text-amber-700 shrink-0" />
                          <div className="truncate">
                            <div>Console Super-Admin</div>
                            <span className="text-xs text-amber-700/80 font-normal block">
                              Administration globale de la plateforme
                            </span>
                          </div>
                        </Link>
                      )}
                    </div>

                    {/* Déconnexion */}
                    <div className="pt-1.5 mt-1 border-t border-neutral-100">
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          signOut({ callbackUrl: "/login" });
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50/70 transition-colors cursor-pointer text-left font-semibold text-sm"
                      >
                        <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                        <span>Se déconnecter</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <NewEstablishmentModal
        isOpen={isNewEstablishmentModalOpen}
        onClose={() => setIsNewEstablishmentModalOpen(false)}
      />
    </header>
  );
}
