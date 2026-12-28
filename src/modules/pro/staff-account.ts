import { Prisma, type StaffPermission } from "@prisma/client";
import { db } from "@/lib/db";
import { sendProInvitation } from "@/modules/auth/auth.service";

/** Compte et accès d'un collaborateur, gérés par le gérant. */

export const pendingAccountSelect = { passwordHash: true, emailVerified: true, _count: { select: { accounts: true } } } as const;

/** Compte créé par une invitation que la personne n'a pas encore acceptée. */
export function isPendingAccount(user: { passwordHash: string | null; emailVerified: Date | null; _count: { accounts: number } }) {
  return !user.passwordHash && !user.emailVerified && user._count.accounts === 0;
}

const EMAIL_TAKEN = "Cette adresse a déjà un compte Prestalinea. Utilisez une autre adresse pour ce collaborateur.";

export interface StaffAccessInput {
  permissions: StaffPermission[];
  /** Adresse à inviter, ou nouvelle adresse tant que l'invitation n'est pas acceptée. */
  email?: string;
  resend?: boolean;
}

/** Enregistre les accès et, si une adresse est donnée, invite la personne. Renvoie l'état de l'invitation. */
export async function updateStaffAccess(venueId: string, staffId: string, input: StaffAccessInput): Promise<{ invitation: "NONE" | "SENT" | "FAILED" }> {
  const email = input.email?.trim().toLowerCase();
  let invite: { userId: string; venueName: string } | null = null;
  try {
    invite = await db.$transaction(async (tx) => {
      const staff = await tx.staffMember.findFirst({
        where: { id: staffId, venueId, isActive: true },
        select: { name: true, venue: { select: { name: true, ownerId: true } }, user: { select: { id: true, email: true, ...pendingAccountSelect } } },
      });
      if (!staff) throw new Error("Collaborateur introuvable.");
      if (staff.user?.id === staff.venue.ownerId) throw new Error("Le gérant a toujours accès à tout.");
      await tx.staffMember.update({ where: { id: staffId }, data: { permissions: [...new Set(input.permissions)] } });

      const venueName = staff.venue.name;
      if (!staff.user) {
        if (!email) return null;
        const [firstName, ...rest] = staff.name.trim().split(/\s+/);
        const user = await tx.user.create({ data: { email, firstName, lastName: rest.join(" "), role: "PRO" }, select: { id: true } });
        // Condition reprise à l'écriture : deux invitations simultanées ne créent pas deux comptes
        const linked = await tx.staffMember.updateMany({ where: { id: staffId, userId: null }, data: { userId: user.id } });
        if (linked.count === 0) throw new Error("Cette personne vient déjà d'être invitée.");
        return { userId: user.id, venueName };
      }
      const isNewEmail = Boolean(email) && email !== staff.user.email;
      if (!isNewEmail && !input.resend) return null;
      if (!isPendingAccount(staff.user)) throw new Error("Cette personne a déjà activé son compte : elle seule peut changer son adresse.");
      if (isNewEmail) {
        await tx.user.update({ where: { id: staff.user.id }, data: { email } });
        // Le lien parti à l'ancienne adresse ne doit plus ouvrir ce compte
        await tx.authToken.updateMany({ where: { userId: staff.user.id, usedAt: null }, data: { usedAt: new Date() } });
      }
      return { userId: staff.user.id, venueName };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new Error(EMAIL_TAKEN);
    throw err;
  }
  if (!invite) return { invitation: "NONE" };
  const { email: result } = await sendProInvitation(invite.userId, invite.venueName, { isStaff: true });
  return { invitation: result.success ? "SENT" : "FAILED" };
}
