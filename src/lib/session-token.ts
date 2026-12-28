import type { JWT } from "next-auth/jwt";
import { db } from "@/lib/db";

/**
 * Relit le compte en base à chaque lecture de session, jamais depuis la requête du navigateur.
 * Renvoie null si le compte n'existe plus : la session est alors fermée, au lieu de garder
 * un visiteur « connecté » à un compte supprimé dont toutes les actions échouent.
 */
export async function refreshSessionToken(token: JWT, refreshProfile = false): Promise<JWT | null> {
  if (!token.id) return token;

  let user;
  try {
    user = await db.user.findUnique({
      where: { id: token.id as string },
      select: {
        role: true,
        firstName: true,
        lastName: true,
        phone: true,
        ownedVenues: { select: { id: true, slug: true }, take: 1 },
        staffProfiles: { where: { isActive: true }, select: { id: true, venueId: true } },
      },
    });
  } catch {
    return token; // Base indisponible un instant : on ne déconnecte personne
  }
  if (!user) return null;

  const next: JWT = { ...token, role: user.role };
  if (refreshProfile) {
    next.firstName = user.firstName;
    next.lastName = user.lastName;
    next.phone = user.phone;
    next.name = `${user.firstName} ${user.lastName}`.trim();
  } else {
    next.firstName ||= user.firstName;
    next.lastName ||= user.lastName;
    next.phone ||= user.phone;
  }
  // Collaborateur retiré de l'équipe : la session déjà ouverte perd l'accès au salon
  if (next.staffId && !user.staffProfiles.some((p) => p.id === next.staffId)) {
    next.staffId = null;
    next.venueId = null;
    next.venueSlug = null;
  }
  if (!next.venueId && !next.staffId) {
    if (user.ownedVenues[0]) {
      next.venueId = user.ownedVenues[0].id;
      next.venueSlug = user.ownedVenues[0].slug;
    } else if (user.staffProfiles[0]) {
      next.venueId = user.staffProfiles[0].venueId;
      next.staffId = user.staffProfiles[0].id;
    }
  }
  return next;
}
