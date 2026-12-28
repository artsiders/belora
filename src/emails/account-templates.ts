/**
 * E-mails liés au compte : vérification d'adresse, mot de passe, invitation pro.
 * Les liens contiennent un jeton à usage unique ; la durée de validité est toujours indiquée.
 */
import {
  renderEmailLayout,
  emailHeading,
  emailParagraph,
  emailButton,
  emailCard,
  esc,
  appUrl,
  EMAIL_COLORS,
} from "./layout";
import type { RenderedEmail } from "./templates";

function linkFallback(href: string): string {
  return emailParagraph(
    `Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br /><a href="${esc(href)}" style="color:${EMAIL_COLORS.plum};word-break:break-all;">${esc(href)}</a>`,
    { muted: true, small: true }
  );
}

function formatValidity(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} heure${minutes >= 120 ? "s" : ""}`;
  return `${Math.round(minutes / (24 * 60))} jours`;
}

function securityNote(text: string): string {
  return emailCard(`<p style="margin:0;font-size:13px;line-height:1.55;color:${EMAIL_COLORS.muted};">${text}</p>`);
}

/** Un salon peut s'inscrire sans donner son prénom tout de suite. */
const greet = (word: string, firstName: string) => (firstName ? `${word}, ${esc(firstName)}` : word);

export function renderEmailVerificationEmail(input: {
  firstName: string;
  token: string;
  validityMinutes: number;
  isPro: boolean;
}): RenderedEmail {
  const href = appUrl(`/verify-email?token=${encodeURIComponent(input.token)}`);
  const subject = input.isPro ? "Bienvenue sur Prestalinea Pro : confirmez votre e-mail" : "Bienvenue sur Prestalinea : confirmez votre e-mail";
  const intro = input.isPro
    ? "Votre établissement est créé. Confirmez votre adresse e-mail pour recevoir vos nouvelles réservations et sécuriser votre compte."
    : "Votre compte est créé. Confirmez votre adresse e-mail pour recevoir vos confirmations de rendez-vous et sécuriser votre compte.";

  const body = [
    emailHeading(greet("Bienvenue", input.firstName)),
    emailParagraph(intro),
    emailButton("Confirmer mon adresse e-mail", href),
    emailParagraph(`Ce lien est valable ${formatValidity(input.validityMinutes)}.`, { muted: true, small: true }),
    linkFallback(href),
    securityNote("Vous n'êtes pas à l'origine de cette inscription ? Ignorez simplement cet e-mail, aucun compte ne sera activé à votre nom."),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: "Un clic pour confirmer votre adresse e-mail.",
      body,
      audience: input.isPro ? "pro" : "account",
    }),
  };
}

export function renderPasswordResetEmail(input: { firstName: string; token: string; validityMinutes: number }): RenderedEmail {
  const href = appUrl(`/reset-password?token=${encodeURIComponent(input.token)}`);
  const subject = "Réinitialisation de votre mot de passe Prestalinea";
  const body = [
    emailHeading("Choisissez un nouveau mot de passe"),
    emailParagraph(
      `${input.firstName ? `Bonjour ${esc(input.firstName)}` : "Bonjour"}, nous avons reçu une demande de réinitialisation du mot de passe de votre compte.`
    ),
    emailButton("Choisir un nouveau mot de passe", href),
    emailParagraph(`Ce lien est valable ${formatValidity(input.validityMinutes)} et ne peut servir qu'une seule fois.`, {
      muted: true,
      small: true,
    }),
    linkFallback(href),
    securityNote(
      "Vous n'avez rien demandé ? Ignorez cet e-mail : votre mot de passe actuel reste valable et personne ne peut le modifier sans ce lien."
    ),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({ title: subject, preheader: "Votre lien pour choisir un nouveau mot de passe.", body, audience: "account" }),
  };
}

export function renderPasswordChangedEmail(input: { firstName: string; email: string; changedAt: string }): RenderedEmail {
  const subject = "Votre mot de passe Prestalinea a été modifié";
  const body = [
    emailHeading("Mot de passe modifié"),
    emailParagraph(
      `${input.firstName ? `Bonjour ${esc(input.firstName)}` : "Bonjour"}, le mot de passe du compte <strong>${esc(input.email)}</strong> a été modifié le ${esc(input.changedAt)}.`
    ),
    emailParagraph("Si c'est bien vous, vous n'avez rien à faire."),
    securityNote(
      `Ce n'est pas vous ? Réinitialisez immédiatement votre mot de passe depuis la page <a href="${esc(appUrl("/forgot-password"))}" style="color:${EMAIL_COLORS.plum};">Mot de passe oublié</a> et écrivez-nous à <a href="mailto:contact@prestalinea.com" style="color:${EMAIL_COLORS.plum};">contact@prestalinea.com</a>.`
    ),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({ title: subject, preheader: "Une alerte de sécurité concernant votre compte.", body, audience: "account" }),
  };
}

export function renderProInvitationEmail(input: {
  firstName: string;
  venueName: string;
  token: string;
  validityMinutes: number;
  /** Collaborateur invité par le gérant de l'établissement. */
  isStaff?: boolean;
}): RenderedEmail {
  const href = appUrl(`/reset-password?token=${encodeURIComponent(input.token)}`);
  const subject = input.isStaff
    ? `${input.venueName} vous ouvre un accès à son agenda`
    : `${input.venueName} est sur Prestalinea : activez votre espace pro`;
  const body = [
    emailHeading(greet("Bienvenue", input.firstName)),
    emailParagraph(
      input.isStaff
        ? `<strong>${esc(input.venueName)}</strong> vous a ajouté à son équipe sur Prestalinea. Choisissez votre mot de passe pour consulter votre agenda.`
        : `L'équipe Prestalinea a créé l'espace de <strong>${esc(input.venueName)}</strong>. Choisissez votre mot de passe pour accéder à votre agenda, vos clients et vos réglages.`
    ),
    emailButton(input.isStaff ? "Activer mon accès" : "Activer mon espace pro", href),
    emailParagraph(`Ce lien d'activation est valable ${formatValidity(input.validityMinutes)}.`, { muted: true, small: true }),
    linkFallback(href),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({ title: subject, preheader: "Choisissez votre mot de passe pour accéder à votre espace.", body, audience: "pro" }),
  };
}
