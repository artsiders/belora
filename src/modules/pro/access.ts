import type { StaffPermission } from "@prisma/client";

/** Ce que le gérant peut ouvrir à un collaborateur. Sans aucun accès, il garde son agenda et son pointage. */

export interface VenueAccess {
  /** Gérant du salon (ou administrateur) : tout lui est ouvert. */
  isManager: boolean;
  permissions: StaffPermission[];
  /** Fiche d'équipe de la personne connectée. */
  staffId: string | null;
}

/** "MANAGER" : jamais ouvert à un collaborateur. Une liste : un seul de ces accès suffit. */
export type AccessNeed = StaffPermission | StaffPermission[] | "MANAGER";

export const STAFF_PERMISSIONS: { value: StaffPermission; label: string; description: string }[] = [
  { value: "TEAM_AGENDA", label: "Agenda de toute l'équipe", description: "Voir et modifier les rendez-vous de ses collègues." },
  { value: "CHECKOUT", label: "Caisse", description: "Encaisser, clôturer la journée et voir le chiffre du jour." },
  { value: "CLIENTS", label: "Fichier clients", description: "Coordonnées, historique et dépenses de tous les clients." },
  { value: "SHOP", label: "Boutique", description: "Commandes, produits, stock et réglages de la boutique." },
  { value: "SERVICES", label: "Prestations et prix", description: "Prestations, tarifs, cabines et postes." },
  { value: "TEAM_HOURS", label: "Horaires de l'équipe", description: "Plannings et pointage de tous." },
  { value: "STATS", label: "Statistiques", description: "Chiffre d'affaires, ventes, clients et remplissage de l'équipe." },
  { value: "SETTINGS", label: "Réglages de l'établissement", description: "Fiche publique, horaires, caisse et messages aux clients." },
];

export function hasAccess(access: VenueAccess, need: AccessNeed): boolean {
  if (access.isManager) return true;
  if (need === "MANAGER") return false;
  return (Array.isArray(need) ? need : [need]).some((p) => access.permissions.includes(p));
}

/** Fiche à laquelle l'agenda est limité, ou undefined si toute l'équipe est visible. */
export function ownAgendaOnly(access: VenueAccess): string | undefined {
  return hasAccess(access, "TEAM_AGENDA") ? undefined : (access.staffId ?? "");
}

/** Pages des réglages, dans l'ordre du menu. */
const PAGES: { path: string; need: AccessNeed }[] = [
  { path: "/pro/checkout", need: "CHECKOUT" },
  { path: "/pro/orders", need: "SHOP" },
  { path: "/pro/clients", need: "CLIENTS" },
  { path: "/pro/stats", need: "STATS" },
  { path: "/pro/settings/services", need: "SERVICES" },
  { path: "/pro/settings/establishment", need: "SETTINGS" },
  { path: "/pro/settings/team", need: "TEAM_HOURS" },
  { path: "/pro/settings/products", need: "SHOP" },
  { path: "/pro/settings/shop", need: "SHOP" },
  { path: "/pro/settings/cash-register", need: "SETTINGS" },
  { path: "/pro/settings/notifications", need: "SETTINGS" },
  { path: "/pro/settings/subscription", need: "MANAGER" },
  { path: "/pro/settings", need: "SERVICES" },
];

/** Accès demandé par une page de l'espace pro ; null si elle est ouverte à toute l'équipe. */
export function pageNeed(pathname: string): AccessNeed | null {
  return PAGES.find((p) => pathname === p.path || pathname.startsWith(`${p.path}/`))?.need ?? null;
}

/** Première page de réglages ouverte à cette personne. */
export function firstSettingsPage(access: VenueAccess): string | null {
  return PAGES.find((p) => p.path.startsWith("/pro/settings/") && hasAccess(access, p.need))?.path ?? null;
}
