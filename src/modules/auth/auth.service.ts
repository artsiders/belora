import bcrypt from "bcryptjs";
import { AuthTokenType, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { sendEmail, type EmailResult } from "@/lib/email";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderPasswordChangedEmail,
  renderProInvitationEmail,
} from "@/emails/account-templates";
import { appUrl } from "@/emails/layout";
import {
  consumeAuthToken,
  issueAuthToken,
  peekAuthToken,
  TokenRateLimitError,
  TOKEN_TTL_MINUTES,
} from "./auth-token.service";

const BCRYPT_ROUNDS = 10;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

function formatNowParis(): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());
}

/* ------------------------------------------------------------ Vérification d'e-mail */

export async function sendEmailVerification(
  userId: string,
  opts: { enforceRateLimit?: boolean } = {}
): Promise<EmailResult | { success: true; alreadyVerified: true }> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, firstName: true, role: true, emailVerified: true },
  });
  if (!user) return { success: false, error: "Compte introuvable" };
  if (user.emailVerified) return { success: true, alreadyVerified: true };

  const { token } = await issueAuthToken(userId, AuthTokenType.EMAIL_VERIFICATION, opts);
  return sendEmail(
    user.email,
    renderEmailVerificationEmail({
      firstName: user.firstName,
      token,
      validityMinutes: TOKEN_TTL_MINUTES.EMAIL_VERIFICATION,
      isPro: user.role === Role.PRO,
    }),
    "email_verification"
  );
}

export async function verifyEmail(token: string): Promise<{ email: string; role: Role }> {
  const record = await consumeAuthToken(token, [AuthTokenType.EMAIL_VERIFICATION]);
  const user = await db.user.update({
    where: { id: record.userId },
    data: { emailVerified: new Date() },
    select: { email: true, role: true },
  });
  return user;
}

/* ------------------------------------------------------------ Mot de passe */

/**
 * Demande de réinitialisation. Ne révèle jamais si l'adresse existe :
 * la réponse est identique dans tous les cas.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: { id: true, email: true, firstName: true },
  });
  if (!user) return;

  try {
    const { token } = await issueAuthToken(user.id, AuthTokenType.PASSWORD_RESET, { enforceRateLimit: true });
    await sendEmail(
      user.email,
      renderPasswordResetEmail({
        firstName: user.firstName,
        token,
        validityMinutes: TOKEN_TTL_MINUTES.PASSWORD_RESET,
      }),
      "password_reset"
    );
  } catch (err) {
    // Limite atteinte : on reste silencieux pour ne pas révéler l'existence du compte.
    if (!(err instanceof TokenRateLimitError)) throw err;
  }
}

/** Informations affichées sur la page du lien (prénom, type de lien), sans consommer le jeton. */
export async function describePasswordToken(token: string) {
  const record = await peekAuthToken(token, [AuthTokenType.PASSWORD_RESET, AuthTokenType.PRO_INVITATION]);
  if (!record) return null;
  return {
    firstName: record.user.firstName,
    email: record.user.email,
    isInvitation: record.type === AuthTokenType.PRO_INVITATION,
  };
}

/**
 * Définit le nouveau mot de passe à partir d'un lien de réinitialisation ou d'invitation.
 * Cliquer sur le lien prouve la possession de l'adresse : l'e-mail est marqué vérifié.
 */
export async function resetPasswordWithToken(
  token: string,
  password: string
): Promise<{ email: string; role: Role; isInvitation: boolean }> {
  const record = await consumeAuthToken(token, [AuthTokenType.PASSWORD_RESET, AuthTokenType.PRO_INVITATION]);
  const passwordHash = await hashPassword(password);

  const user = await db.user.update({
    where: { id: record.userId },
    data: { passwordHash, emailVerified: new Date() },
    select: { email: true, firstName: true, role: true },
  });

  // Tous les autres liens de réinitialisation en circulation deviennent inutilisables.
  await db.authToken.updateMany({
    where: { userId: record.userId, type: AuthTokenType.PASSWORD_RESET, usedAt: null },
    data: { usedAt: new Date() },
  });

  const isInvitation = record.type === AuthTokenType.PRO_INVITATION;
  if (!isInvitation) {
    await sendEmail(
      user.email,
      renderPasswordChangedEmail({ firstName: user.firstName, email: user.email, changedAt: formatNowParis() }),
      "password_changed"
    );
  }

  return { email: user.email, role: user.role, isInvitation };
}

/* ------------------------------------------------------------ Invitation pro */

/** Lien pour choisir son mot de passe : gérant d'un établissement créé par l'admin, ou collaborateur invité. */
export async function sendProInvitation(
  userId: string,
  venueName: string,
  opts: { isStaff?: boolean } = {}
): Promise<{ invitationUrl: string; email: EmailResult }> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, firstName: true } });
  const { token } = await issueAuthToken(userId, AuthTokenType.PRO_INVITATION, { enforceRateLimit: opts.isStaff });
  const email = await sendEmail(
    user.email,
    renderProInvitationEmail({
      firstName: user.firstName,
      venueName,
      token,
      validityMinutes: TOKEN_TTL_MINUTES.PRO_INVITATION,
      isStaff: opts.isStaff,
    }),
    "pro_invitation"
  );
  return { invitationUrl: appUrl(`/reset-password?token=${encodeURIComponent(token)}`), email };
}
