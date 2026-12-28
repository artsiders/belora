/**
 * Gabarits des e-mails transactionnels Prestalinea.
 * Chaque gabarit fournit le contenu ; l'en-tête et le pied de page viennent de layout.ts.
 * Toutes les données saisies par les utilisateurs passent par esc().
 */
import { venueWords } from "@/modules/health/health";
import {
  renderEmailLayout,
  emailHeading,
  emailParagraph,
  emailButton,
  emailCard,
  emailRows,
  emailSectionTitle,
  esc,
  appUrl,
  EMAIL_COLORS,
} from "./layout";

export interface EmailService {
  name: string;
  durationMinutes: number;
  priceCents: number;
}

export interface BookingEmailData {
  reference: string;
  venueName: string;
  /** Slug public du salon, pour le lien « reprendre un rendez-vous ». */
  venueSlug?: string | null;
  venueAddress: string;
  venueCity: string;
  venuePhone?: string | null;
  staffName?: string | null;
  clientName: string;
  clientEmail?: string | null;
  clientPhone: string;
  /** Ex : "mardi 24 novembre 2026", dans le fuseau du salon. */
  dateFormatted: string;
  /** Ex : "14h00", dans le fuseau du salon. */
  timeFormatted: string;
  services: EmailService[];
  totalPriceCents: number;
  paidOnlineCents: number;
  remainingCents: number;
  cancellationDelayHours: number;
  /** Cabinet de santé : vocabulaire adapté, première visite ou suivi, proche concerné. */
  isHealth?: boolean;
  visitType?: string;
  patientName?: string | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

export function formatEuros(cents: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" })
    .format(cents / 100)
    .replace(/ | /g, "&nbsp;");
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

function venueCard(data: BookingEmailData, extra = ""): string {
  return emailCard(
    `<p style="margin:0 0 2px 0;font-size:16px;font-weight:700;color:${EMAIL_COLORS.ink};">${esc(data.venueName)}</p>
     <p style="margin:0;font-size:14px;line-height:1.5;color:${EMAIL_COLORS.muted};">${esc(data.venueAddress)}, ${esc(data.venueCity)}</p>
     ${data.venuePhone ? `<p style="margin:4px 0 0 0;font-size:14px;color:${EMAIL_COLORS.muted};">${esc(data.venuePhone)}</p>` : ""}
     ${extra}`,
    { accent: true }
  );
}

function appointmentRows(data: BookingEmailData): string {
  const rows = [
    { label: "Date", value: esc(data.dateFormatted) },
    { label: "Heure", value: esc(data.timeFormatted) },
  ];
  if (data.staffName) rows.push({ label: "Avec", value: esc(data.staffName) });
  if (data.visitType) rows.push({ label: "Type", value: esc(data.visitType) });
  if (data.patientName) rows.push({ label: "Patient", value: esc(data.patientName) });
  rows.push({ label: "Référence", value: esc(data.reference) });
  return emailRows(rows, { separated: true });
}

function servicesRows(data: BookingEmailData): string {
  return emailRows(
    data.services.map((s) => ({
      label: `${esc(s.name)} <span style="color:${EMAIL_COLORS.subtle};">&middot; ${formatDuration(s.durationMinutes)}</span>`,
      value: formatEuros(s.priceCents),
    })),
    { separated: true }
  );
}

function paymentRows(data: BookingEmailData): string {
  const rows: { label: string; value: string; strong?: boolean; highlight?: boolean }[] = [
    { label: "Total", value: formatEuros(data.totalPriceCents) },
  ];
  if (data.paidOnlineCents > 0) rows.push({ label: "Réglé en ligne", value: `&minus;${formatEuros(data.paidOnlineCents)}` });
  rows.push({
    label: data.remainingCents > 0 ? "À régler sur place" : "Reste à régler",
    value: formatEuros(data.remainingCents),
    strong: true,
    highlight: true,
  });
  return emailRows(rows);
}

/* ---------------------------------------------------------------- Client */

export function renderBookingConfirmationEmail(data: BookingEmailData): RenderedEmail {
  const subject = `Rendez-vous confirmé chez ${data.venueName} le ${data.dateFormatted}`;
  const body = [
    emailHeading(`Votre rendez-vous est confirmé`),
    emailParagraph(
      `Bonjour ${esc(data.clientName)}, <strong>${esc(data.venueName)}</strong> vous attend le <strong>${esc(data.dateFormatted)}</strong> à <strong>${esc(data.timeFormatted)}</strong>.`
    ),
    venueCard(data),
    appointmentRows(data),
    emailSectionTitle(data.isHealth ? "Votre consultation" : "Vos prestations"),
    servicesRows(data),
    paymentRows(data),
    emailButton("Gérer mon rendez-vous", appUrl("/account")),
    emailParagraph(
      data.paidOnlineCents > 0
        ? `Vous êtes remboursé si vous annulez au moins ${data.cancellationDelayHours} h avant le rendez-vous, depuis votre espace personnel. Passé ce délai, le salon garde les ${formatEuros(data.paidOnlineCents)} payés en ligne.`
        : `Annulation gratuite jusqu'à ${data.cancellationDelayHours} h avant le rendez-vous, depuis votre espace personnel.`,
      { muted: true, small: true }
    ),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `${data.venueName} — ${data.dateFormatted} à ${data.timeFormatted}. Référence ${data.reference}.`,
      body,
    }),
  };
}

export function renderBookingReminderEmail(data: BookingEmailData): RenderedEmail {
  const subject = `Rappel : rendez-vous le ${data.dateFormatted} à ${data.timeFormatted} chez ${data.venueName}`;
  const body = [
    emailHeading(`À très vite, ${esc(data.clientName)}`),
    emailParagraph(
      `Petit rappel de votre rendez-vous chez <strong>${esc(data.venueName)}</strong> le <strong>${esc(data.dateFormatted)}</strong> à <strong>${esc(data.timeFormatted)}</strong>.`
    ),
    venueCard(data),
    emailSectionTitle(data.isHealth ? "Votre consultation" : "Vos prestations"),
    servicesRows(data),
    paymentRows(data),
    emailButton("Voir mon rendez-vous", appUrl("/account")),
    emailParagraph(
      `Un empêchement ? Merci de prévenir ${venueWords(data.isHealth).theVenue} au plus tôt${data.venuePhone ? ` au ${esc(data.venuePhone)}` : ""}, ou d'annuler depuis votre espace.`,
      { muted: true, small: true }
    ),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `${data.dateFormatted} à ${data.timeFormatted} chez ${data.venueName}, ${data.venueAddress}.`,
      body,
    }),
  };
}

export type CancelledBy = "client" | "venue" | "platform";

export interface CancellationEmailOptions {
  cancelledBy: CancelledBy;
  /** Motif saisi par la personne qui annule (jamais un libellé interne). */
  reason?: string | null;
  /** Ce que devient l'argent payé en ligne ; null si rien n'avait été payé. */
  onlinePayment: { cents: number; isRefunded: boolean } | null;
}

function reasonCard(reason?: string | null): string {
  return reason
    ? emailCard(`<p style="margin:0;font-size:14px;line-height:1.5;color:${EMAIL_COLORS.text};"><strong>Motif :</strong> ${esc(reason)}</p>`)
    : "";
}

function refundSentence(d: BookingEmailData, by: CancelledBy, p: { cents: number; isRefunded: boolean }): string {
  const amount = formatEuros(p.cents);
  if (p.isRefunded) return `Les <strong>${amount}</strong> payés en ligne vous sont remboursés sur la carte utilisée, sous 5 à 10 jours.`;
  if (by === "client") return `Le délai d'annulation de ${d.cancellationDelayHours} h était passé : le salon garde les <strong>${amount}</strong> payés en ligne.`;
  return `Les <strong>${amount}</strong> payés en ligne doivent vous être remboursés. Si vous ne les recevez pas sous 10 jours, écrivez à <a href="mailto:contact@prestalinea.com" style="color:${EMAIL_COLORS.plum};">contact@prestalinea.com</a>.`;
}

/** Créneau libéré faute de paiement : rien n'a été débité, le client peut recommencer. */
export function renderUnpaidBookingEmail(data: BookingEmailData): RenderedEmail {
  const subject = `Votre créneau chez ${data.venueName} n'est pas confirmé`;
  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: "Le paiement n'a pas été terminé. Rien n'a été débité.",
      body: [
        emailHeading("Votre rendez-vous n'est pas confirmé"),
        emailParagraph(
          `Bonjour ${esc(data.clientName)}, vous aviez choisi le <strong>${esc(data.dateFormatted)}</strong> à <strong>${esc(data.timeFormatted)}</strong> chez <strong>${esc(data.venueName)}</strong>. Le paiement en ligne n'a pas été terminé à temps : le créneau est de nouveau libre et rien n'a été débité.`
        ),
        emailButton("Choisir un nouveau créneau", data.venueSlug ? appUrl(`/book/${encodeURIComponent(data.venueSlug)}`) : appUrl("/search")),
      ].join(""),
    }),
  };
}

const CLIENT_CANCELLATION_COPY: Record<CancelledBy, { heading: string; intro: (d: BookingEmailData) => string }> = {
  client: {
    heading: "Votre rendez-vous est annulé",
    intro: (d) =>
      `Bonjour ${esc(d.clientName)}, comme demandé, votre rendez-vous chez <strong>${esc(d.venueName)}</strong> du <strong>${esc(d.dateFormatted)}</strong> à <strong>${esc(d.timeFormatted)}</strong> est annulé.`,
  },
  venue: {
    heading: "Le salon a dû annuler votre rendez-vous",
    intro: (d) =>
      `Bonjour ${esc(d.clientName)}, nous sommes désolés : <strong>${esc(d.venueName)}</strong> ne pourra pas vous recevoir le <strong>${esc(d.dateFormatted)}</strong> à <strong>${esc(d.timeFormatted)}</strong>. Votre rendez-vous est annulé.`,
  },
  platform: {
    heading: "Votre rendez-vous a été annulé",
    intro: (d) =>
      `Bonjour ${esc(d.clientName)}, l'équipe Prestalinea a annulé votre rendez-vous chez <strong>${esc(d.venueName)}</strong> du <strong>${esc(d.dateFormatted)}</strong> à <strong>${esc(d.timeFormatted)}</strong>.`,
  },
};

export function renderBookingCancellationEmail(data: BookingEmailData, opts: CancellationEmailOptions): RenderedEmail {
  const copy = CLIENT_CANCELLATION_COPY[opts.cancelledBy];
  const subject =
    opts.cancelledBy === "client"
      ? `Rendez-vous annulé chez ${data.venueName}`
      : `Votre rendez-vous chez ${data.venueName} est annulé`;
  const rebookHref = data.venueSlug ? appUrl(`/venue/${encodeURIComponent(data.venueSlug)}`) : appUrl("/search");

  const body = [
    emailHeading(data.isHealth && opts.cancelledBy === "venue" ? "Le cabinet a dû annuler votre rendez-vous" : copy.heading),
    emailParagraph(copy.intro(data)),
    reasonCard(opts.reason),
    appointmentRows(data),
    opts.onlinePayment ? emailParagraph(refundSentence(data, opts.cancelledBy, opts.onlinePayment)) : "",
    emailButton(opts.cancelledBy === "client" ? "Reprendre un rendez-vous" : "Choisir un autre créneau", rebookHref),
    opts.cancelledBy === "platform"
      ? emailParagraph(
          `Une question ? Répondez-nous à <a href="mailto:contact@prestalinea.com" style="color:${EMAIL_COLORS.plum};">contact@prestalinea.com</a>.`,
          { muted: true, small: true }
        )
      : "",
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `${data.venueName} — ${data.dateFormatted} à ${data.timeFormatted}. Référence ${data.reference}.`,
      body,
    }),
  };
}

export interface ReceiptEmailData {
  clientName: string;
  venueName: string;
  venueAddress: string;
  venueCity: string;
  ticketNumber: string;
  date: string;
  lines: { description: string; quantity: number; priceCents: number }[];
  totalTtcCents: number;
  vatAmountCents: number;
  paymentMethodText: string;
}

export function renderReceiptEmail(data: ReceiptEmailData): RenderedEmail {
  const subject = `Votre ticket de caisse ${data.venueName} (${data.ticketNumber})`;
  const body = [
    emailHeading("Merci pour votre visite"),
    emailParagraph(`Bonjour ${esc(data.clientName)}, voici le ticket de votre passage chez <strong>${esc(data.venueName)}</strong>.`),
    emailCard(
      `<p style="margin:0 0 2px 0;font-size:16px;font-weight:700;color:${EMAIL_COLORS.ink};">${esc(data.venueName)}</p>
       <p style="margin:0;font-size:14px;color:${EMAIL_COLORS.muted};">${esc(data.venueAddress)}, ${esc(data.venueCity)}</p>
       <p style="margin:6px 0 0 0;font-size:13px;color:${EMAIL_COLORS.subtle};">Ticket n° ${esc(data.ticketNumber)} &middot; ${esc(data.date)}</p>`,
      { accent: true }
    ),
    emailRows(
      data.lines.map((l) => ({
        label: `${l.quantity > 1 ? `${l.quantity} &times; ` : ""}${esc(l.description)}`,
        value: formatEuros(l.priceCents),
      })),
      { separated: true }
    ),
    emailRows([
      { label: "Total TTC", value: formatEuros(data.totalTtcCents), strong: true, highlight: true },
      { label: "Dont TVA", value: formatEuros(data.vatAmountCents) },
      { label: "Règlement", value: esc(data.paymentMethodText) },
    ]),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `Ticket ${data.ticketNumber} — ${data.venueName}.`,
      body,
    }),
  };
}

/* ---------------------------------------------------------------- Pro */

export function renderProNewBookingEmail(data: BookingEmailData): RenderedEmail {
  const subject = `Nouveau rendez-vous : ${data.clientName}, ${data.dateFormatted} à ${data.timeFormatted}`;
  const clientLines = [
    `<p style="margin:0 0 2px 0;font-size:16px;font-weight:700;color:${EMAIL_COLORS.ink};">${esc(data.clientName)}</p>`,
    `<p style="margin:0;font-size:14px;color:${EMAIL_COLORS.muted};">${esc(data.clientPhone)}</p>`,
    data.clientEmail ? `<p style="margin:2px 0 0 0;font-size:14px;color:${EMAIL_COLORS.muted};">${esc(data.clientEmail)}</p>` : "",
  ].join("");

  const body = [
    emailHeading("Nouveau rendez-vous"),
    emailParagraph(`Un ${venueWords(data.isHealth).client} vient de réserver chez <strong>${esc(data.venueName)}</strong>. Le rendez-vous est déjà dans votre agenda.`),
    emailCard(clientLines, { accent: true }),
    appointmentRows(data),
    emailSectionTitle(data.isHealth ? "Consultation" : "Prestations"),
    servicesRows(data),
    paymentRows(data),
    emailButton("Ouvrir l'agenda", appUrl("/pro/agenda")),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `${data.clientName} — ${data.dateFormatted} à ${data.timeFormatted}.`,
      body,
      audience: "pro",
    }),
  };
}

const PRO_CANCELLATION_INTRO: Record<Exclude<CancelledBy, "venue">, string> = {
  client: "Le client a annulé son rendez-vous depuis son espace.",
  platform: "L'équipe Prestalinea a annulé ce rendez-vous.",
};

export function renderProCancellationEmail(
  data: BookingEmailData,
  opts: { cancelledBy: Exclude<CancelledBy, "venue">; reason?: string | null }
): RenderedEmail {
  const subject = `Rendez-vous annulé : ${data.clientName}, ${data.dateFormatted} à ${data.timeFormatted}`;
  const clientLines = [
    `<p style="margin:0 0 2px 0;font-size:16px;font-weight:700;color:${EMAIL_COLORS.ink};">${esc(data.clientName)}</p>`,
    `<p style="margin:0;font-size:14px;color:${EMAIL_COLORS.muted};">${esc(data.clientPhone)}</p>`,
  ].join("");

  const body = [
    emailHeading("Rendez-vous annulé"),
    emailParagraph(`${data.isHealth && opts.cancelledBy === "client" ? "Le patient a annulé son rendez-vous depuis son espace." : PRO_CANCELLATION_INTRO[opts.cancelledBy]} Le créneau est de nouveau disponible à la réservation.`),
    emailCard(clientLines, { accent: true }),
    reasonCard(opts.reason),
    appointmentRows(data),
    emailSectionTitle(data.isHealth ? "Consultation" : "Prestations"),
    servicesRows(data),
    emailButton("Ouvrir l'agenda", appUrl("/pro/agenda")),
  ].join("");

  return {
    subject,
    html: renderEmailLayout({
      title: subject,
      preheader: `${data.clientName} — ${data.dateFormatted} à ${data.timeFormatted} : créneau libéré.`,
      body,
      audience: "pro",
    }),
  };
}
