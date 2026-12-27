"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, ChevronDown, LogOut, Menu, Search, Shield, ShoppingBag, Store, User, X, type LucideIcon } from "lucide-react";
import type { NavigationData } from "@/modules/home/home.service";
import { CartButton } from "./cart-button";

interface AccountLink {
  href: string;
  label: string;
  icon: LucideIcon;
}

function accountLinks(role: string | undefined): AccountLink[] {
  return [
    { href: "/account", label: "Mon compte", icon: User },
    { href: "/account?tab=upcoming", label: "Mes rendez-vous", icon: Calendar },
    { href: "/account?tab=orders", label: "Mes commandes", icon: ShoppingBag },
    ...(role === "PRO" ? [{ href: "/pro/agenda", label: "Espace pro", icon: Store }] : []),
    ...(role === "ADMIN" ? [{ href: "/admin/dashboard", label: "Administration", icon: Shield }] : []),
  ];
}

function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} className="shrink-0" aria-label="Prestalinea, accueil">
      <Image src="/images/logos/prestalinea.svg" alt="Prestalinea" width={183} height={28} priority className="object-contain h-7 w-auto" />
    </Link>
  );
}

interface NavLink {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
}

/** Menu du haut : les métiers sont dans le filtre rond, pas ici. */
function navLinks(navigation: NavigationData | null): NavLink[] {
  return [
    { href: "/search", label: "Salons", isActive: (p) => p === "/search" || p.startsWith("/category/") },
    ...(navigation?.hasProducts === false ? [] : [{ href: "/products", label: "Produits", isActive: (p: string) => p === "/products" }]),
  ];
}

function NavLinks({ navigation, pathname = "" }: { navigation: NavigationData | null; pathname?: string }) {
  return navLinks(navigation).map((l) => {
    const active = l.isActive(pathname);
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-current={active ? "page" : undefined}
        className={`h-full flex items-center border-b-2 whitespace-nowrap transition-colors ${
          active ? "border-primary-600 text-neutral-950" : "border-transparent text-neutral-600 hover:text-neutral-950"
        }`}
      >
        {l.label}
      </Link>
    );
  });
}

/** L'adresse n'est connue qu'à la requête : ces deux éléments restent sous <Suspense> pour ne pas bloquer le pré-rendu. */
function CurrentNavLinks({ navigation }: { navigation: NavigationData | null }) {
  return <NavLinks navigation={navigation} pathname={usePathname()} />;
}

function HeaderSearch() {
  // Ces pages ont déjà leur barre de recherche
  const pathname = usePathname();
  if (["/", "/search", "/products"].includes(pathname) || pathname.startsWith("/category/")) return null;
  return (
    <form action="/search" role="search" className="hidden md:block relative flex-1 max-w-64">
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary-600" aria-hidden />
      <input type="search" name="q" aria-label="Rechercher un salon ou une prestation" placeholder="Salon, prestation, ville" className="input input-xs w-full ps-9" />
    </form>
  );
}

function UserMenu({ name, email, role }: { name: string; email: string; role?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const initials = name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [isOpen]);

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setIsOpen((v) => !v)} aria-expanded={isOpen} aria-label="Menu du compte" className="h-10 ps-1.5 pe-2 flex items-center gap-2 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer">
        <span className="w-7 h-7 rounded-full bg-primary-900 text-white text-xs font-semibold flex items-center justify-center">{initials}</span>
        <span className="hidden lg:block text-sm font-semibold text-neutral-900 max-w-28 truncate">{name.split(" ")[0]}</span>
        <ChevronDown className={`w-4 h-4 text-neutral-500 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {isOpen && (
        <div className="absolute end-0 mt-2 w-64 rounded-xl bg-white border border-neutral-200 shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-100">
            <p className="text-sm font-semibold text-neutral-950 truncate">{name}</p>
            <p className="text-sm text-neutral-500 truncate">{email}</p>
          </div>
          <div className="py-1">
            {accountLinks(role).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setIsOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-800 hover:bg-neutral-50">
                <Icon className="w-4 h-4 text-neutral-500" aria-hidden />
                {label}
              </Link>
            ))}
          </div>
          <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="w-full flex items-center gap-3 px-4 py-3 border-t border-neutral-100 text-sm text-rose-700 hover:bg-rose-50 cursor-pointer">
            <LogOut className="w-4 h-4" aria-hidden />
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}

const emptySubscribe = () => () => {};

export function MainNavClient({ navigation }: { navigation: NavigationData | null }) {
  const { data: session, status } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const user = session?.user;
  const role = (user as { role?: string } | undefined)?.role;
  const name = user?.name || "Mon compte";
  const close = () => setMobileOpen(false);

  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-neutral-200 bg-white">
        <div className="container-belora h-16 flex items-center justify-between gap-4 lg:gap-8">
          <div className="h-full flex items-center gap-8">
            <Logo />
            <nav aria-label="Menu" className="hidden md:flex h-full gap-6 text-sm font-semibold">
              <Suspense fallback={<NavLinks navigation={navigation} />}>
                <CurrentNavLinks navigation={navigation} />
              </Suspense>
            </nav>
          </div>

          <Suspense>
            <HeaderSearch />
          </Suspense>

          <div className="flex items-center gap-1 sm:gap-2">
            <CartButton />
            <div className="hidden md:flex items-center gap-2">
              {status === "loading" ? (
                <span className="w-24 h-8 rounded-lg bg-neutral-100 animate-pulse" aria-hidden />
              ) : user ? (
                <UserMenu name={name} email={user.email ?? ""} role={role} />
              ) : (
                <>
                  <Link href="/pro" className="hidden lg:block px-3 text-sm font-semibold text-neutral-600 hover:text-neutral-950 whitespace-nowrap">
                    Espace professionnel
                  </Link>
                  <Link href="/login" className="btn btn-dark btn-sm">
                    Connexion
                  </Link>
                </>
              )}
            </div>
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu" aria-expanded={mobileOpen} className="md:hidden w-10 h-10 flex items-center justify-center rounded-lg text-neutral-900 hover:bg-neutral-100 cursor-pointer">
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} role="dialog" aria-modal="true" aria-label="Menu" className="md:hidden fixed inset-0 z-50 bg-white flex flex-col">
                <div className="h-16 px-5 border-b border-neutral-200 flex items-center justify-between shrink-0">
                  <Logo onClick={close} />
                  <button type="button" onClick={close} aria-label="Fermer le menu" className="w-10 h-10 flex items-center justify-center rounded-lg text-neutral-900 hover:bg-neutral-100 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col justify-between gap-8">
                  <nav aria-label="Menu principal" className="divide-y divide-neutral-100">
                    {navLinks(navigation).map((l) => (
                      <Link key={l.href} href={l.href} onClick={close} className="block py-3.5 text-lg font-semibold text-neutral-950">
                        {l.label}
                      </Link>
                    ))}
                    {navigation && navigation.activities.length > 0 && (
                      <div className="py-3.5">
                        <p className="text-sm font-semibold text-neutral-500">Métiers</p>
                        {navigation.activities.map((a) => (
                          <Link key={a.slug} href={`/category/${a.slug}`} onClick={close} className="block py-2.5 text-base text-neutral-900">
                            {a.name}
                          </Link>
                        ))}
                      </div>
                    )}
                    <Link href="/help" onClick={close} className="block py-3.5 text-lg font-semibold text-neutral-950">
                      Aide
                    </Link>
                  </nav>
                  {user ? (
                    <div className="space-y-1 pt-4 border-t border-neutral-200">
                      <p className="text-sm font-semibold text-neutral-950">{name}</p>
                      <p className="pb-2 text-sm text-neutral-500 truncate">{user.email}</p>
                      {accountLinks(role).map(({ href, label, icon: Icon }) => (
                        <Link key={href} href={href} onClick={close} className="flex items-center gap-3 py-2.5 text-base text-neutral-800">
                          <Icon className="w-5 h-5 text-neutral-500" aria-hidden />
                          {label}
                        </Link>
                      ))}
                      <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="flex items-center gap-3 py-2.5 text-base text-rose-700 cursor-pointer">
                        <LogOut className="w-5 h-5" aria-hidden />
                        Se déconnecter
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-4 border-t border-neutral-200">
                      <Link href="/login" onClick={close} className="btn btn-primary btn-block">
                        Connexion
                      </Link>
                      <Link href="/register" onClick={close} className="btn btn-outline btn-block">
                        Créer un compte
                      </Link>
                      <Link href="/pro" onClick={close} className="block py-2 text-center text-sm font-semibold text-neutral-600">
                        Espace professionnel
                      </Link>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
