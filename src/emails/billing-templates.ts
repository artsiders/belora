/** E-mails liés à l'abonnement du salon. */
import type { TrialNoticeKind } from "@/modules/billing/trial-notice";
import { renderEmailLayout, emailHeading, emailParagraph, emailButton, esc, appUrl, EMAIL_COLORS } from "./layout";
import type { RenderedEmail } from "./templates";

export interface TrialNoticeEmailInput {
  kind: TrialNoticeKind;
  firstName: string;
  venueName: string;
  /** Ex : « mardi 29 décembre 2026 à 14h00 », dans le fuseau du salon. */
  endsOn: string;
  canPayOnline: boolean;
  contactEmail: string;
}

export function renderTrialNoticeEmail(input: TrialNoticeEmailInput): RenderedEmail {
  const ended = input.kind === "ENDED";
  const subject = ended
    ? `${input.venueName} : votre essai est terminé`
    : input.kind === "LAST_DAY"
      ? `${input.venueName} : dernier jour d'essai`
      : `${input.venueName} : votre essai se termine bientôt`;
  const hello = input.firstName ? `Bonjour ${esc(input.firstName)}` : "Bonjour";
  const venue = `<strong>${esc(input.venueName)}</strong>`;

  const mail = `<a href="mailto:${esc(input.contactEmail)}" style="color:${EMAIL_COLORS.plum};">${esc(input.contactEmail)}</a>`;
  const goal = ended ? "rouvrir les réservations en ligne" : "continuer sans interruption";

  const body = [
    emailHeading(ended ? "Vos réservations en ligne sont fermées" : input.kind === "LAST_DAY" ? "Dernier jour d'essai" : "Votre essai se termine bientôt"),
    emailParagraph(
      ended
        ? `${hello}, l'essai gratuit de ${venue} s'est terminé le ${esc(input.endsOn)}. Votre salon n'apparaît plus dans la recherche et vos clients ne peuvent plus réserver en ligne.`
        : `${hello}, l'essai gratuit de ${venue} se termine le <strong>${esc(input.endsOn)}</strong>. Ensuite, votre salon n'apparaîtra plus dans la recherche et vos clients ne pourront plus réserver en ligne.`
    ),
    emailParagraph(
      input.canPayOnline
        ? `Choisissez votre forfait pour ${goal}.`
        : `Pour ${goal}, écrivez-nous à ${mail} avec le forfait choisi : nous l'activons pour vous.`
    ),
    emailButton(input.canPayOnline ? "Choisir mon forfait" : "Voir les forfaits", appUrl("/pro/settings/subscription")),
    emailParagraph("Votre agenda, vos rendez-vous déjà pris et vos fiches clients restent accessibles.", { muted: true, small: true }),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: ended ? "Réactivez votre salon quand vous voulez." : `Fin de l'essai le ${input.endsOn}.`,
      body,
      audience: "pro",
    }),
  };
}
