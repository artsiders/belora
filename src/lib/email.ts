import { visitTypeLabel } from "@/modules/health/health";
import { paidOnlineCents } from "@/modules/booking/online-payment";
import { Resend } from "resend";
import { PaymentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  renderBookingConfirmationEmail,
  renderProNewBookingEmail,
  renderBookingReminderEmail,
  renderUnpaidBookingEmail,
  renderBookingCancellationEmail,
  renderReceiptEmail,
  renderProCancellationEmail,
  type BookingEmailData,
  type CancelledBy,
  type RenderedEmail,
} from "@/emails/templates";

const DEFAULT_FROM = process.env.EMAIL_FROM || "Prestalinea <noreply@prestalinea.com>";

/** Adresses générées quand le client n'a donné qu'un téléphone : jamais de vrai envoi. */
const PLACEHOLDER_EMAIL_DOMAINS = ["@belora-client.fr", "@prestalinea-client.fr"];

export type EmailResult =
  | { success: true; id: string | null; isMock: boolean }
  | { success: false; error: string };

export const isResendConfigured = () => {
  const key = process.env.RESEND_API_KEY;
  return Boolean(key && key.startsWith("re_") && !key.includes("mock"));
};

let client: Resend | null = null;
function getResend(): Resend {
  client ??= new Resend(process.env.RESEND_API_KEY);
  return client;
}

/**
 * Point d'envoi unique. Ne lève jamais : renvoie un résultat explicite et journalise les échecs.
 * En test ou sans clé configurée, l'envoi est simulé.
 */
export async function sendEmail(to: string | null | undefined, email: RenderedEmail, tag: string): Promise<EmailResult> {
  if (!to) return { success: false, error: "Destinataire manquant" };
  if (PLACEHOLDER_EMAIL_DOMAINS.some((d) => to.toLowerCase().endsWith(d))) {
    return { success: false, error: "Adresse e-mail non communiquée par le client" };
  }

  if (process.env.NODE_ENV === "test" || !isResendConfigured()) {
    console.log(`[e-mail simulé] ${tag} → ${to} : ${email.subject}`);
    return { success: true, id: null, isMock: true };
  }

  try {
    const { data, error } = await getResend().emails.send({
      from: DEFAULT_FROM,
      to,
      subject: email.subject,
      html: email.html,
      tags: [{ name: "type", value: tag }],
    });
    if (error) {
      console.error(`[e-mail] échec ${tag} → ${to} :`, error.message);
      return { success: false, error: error.message };
    }
    return { success: true, id: data?.id ?? null, isMock: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[e-mail] erreur ${tag} → ${to} :`, message);
    return { success: false, error: message };
  }
}

/* ------------------------------------------------------------ Formatage */

/** Date et heure dans le fuseau du salon (le serveur tourne en UTC). */
export function formatInZone(date: Date, timeZone: string) {
  const day = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })
    .format(date)
    .replace(":", "h");
  return { day, time };
}

async function loadBookingEmailData(bookingId: string): Promise<BookingEmailData | null> {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      venue: { include: { activity: { select: { isHealth: true } } } },
      customer: true,
      items: { include: { service: true, staff: true }, orderBy: { startTime: "asc" } },
    },
  });
  if (!booking) return null;

  const first = booking.items[0];
  const { day, time } = formatInZone(first ? new Date(first.startTime) : booking.createdAt, booking.venue.timezone);
  const paidCents = paidOnlineCents(booking);
  const clientName = booking.customer
    ? `${booking.customer.firstName} ${booking.customer.lastName}`.trim() || booking.clientName
    : booking.clientName;

  return {
    reference: booking.reference,
    venueName: booking.venue.name,
    venueSlug: booking.venue.slug,
    venueAddress: booking.venue.address,
    venueCity: booking.venue.city,
    venuePhone: booking.venue.phone,
    staffName: first?.staff?.name ?? null,
    clientName,
    clientEmail: booking.clientEmail || booking.customer?.email,
    clientPhone: booking.clientPhone,
    dateFormatted: day,
    timeFormatted: time,
    services: booking.items.map((item) => ({
      name: item.service.name,
      durationMinutes: item.service.durationMinutes,
      priceCents: item.priceCents,
    })),
    totalPriceCents: booking.totalPriceCents,
    paidOnlineCents: paidCents,
    remainingCents: Math.max(0, booking.totalPriceCents - paidCents),
    cancellationDelayHours: booking.venue.cancellationDelayHours,
    isHealth: booking.venue.activity?.isHealth ?? false,
    visitType: visitTypeLabel(booking.visitType),
    patientName: booking.patientName,
  };
}

/* ------------------------------------------------------------ Envois */

export async function sendBookingConfirmationEmail(bookingId: string): Promise<EmailResult> {
  const data = await loadBookingEmailData(bookingId);
  if (!data) return { success: false, error: "Réservation introuvable" };
  return sendEmail(data.clientEmail, renderBookingConfirmationEmail(data), "booking_confirmation");
}

export async function sendProNewBookingNotificationEmail(bookingId: string): Promise<EmailResult> {
  const [data, to] = await Promise.all([loadBookingEmailData(bookingId), loadProRecipient(bookingId)]);
  if (!data) return { success: false, error: "Réservation introuvable" };
  return sendEmail(to, renderProNewBookingEmail(data), "pro_new_booking");
}

/** Confirmation client + alerte pro, en parallèle. */
export async function sendNewBookingEmails(bookingId: string) {
  const [client, pro] = await Promise.all([
    sendBookingConfirmationEmail(bookingId),
    sendProNewBookingNotificationEmail(bookingId),
  ]);
  return { client, pro };
}

export async function sendBookingReminderEmail(bookingId: string): Promise<EmailResult> {
  const data = await loadBookingEmailData(bookingId);
  if (!data) return { success: false, error: "Réservation introuvable" };
  return sendEmail(data.clientEmail, renderBookingReminderEmail(data), "booking_reminder");
}

export async function sendUnpaidBookingEmail(bookingId: string): Promise<EmailResult> {
  const data = await loadBookingEmailData(bookingId);
  if (!data) return { success: false, error: "Réservation introuvable" };
  return sendEmail(data.clientEmail, renderUnpaidBookingEmail(data), "booking_unpaid");
}

async function loadProRecipient(bookingId: string): Promise<string | null> {
  const row = await db.booking.findUnique({
    where: { id: bookingId },
    select: { venue: { select: { email: true, owner: { select: { email: true } } } } },
  });
  return row ? row.venue.email || row.venue.owner.email : null;
}

/** E-mail d'annulation au client, adapté à l'auteur de l'annulation. */
export async function sendBookingCancellationEmail(
  bookingId: string,
  opts: { cancelledBy: CancelledBy; reason?: string | null }
): Promise<EmailResult> {
  const [data, booking] = await Promise.all([
    loadBookingEmailData(bookingId),
    db.booking.findUnique({ where: { id: bookingId }, select: { paymentStatus: true, depositCents: true } }),
  ]);
  if (!data || !booking) return { success: false, error: "Réservation introuvable" };

  const isRefunded = booking.paymentStatus === PaymentStatus.REFUNDED;
  const onlinePayment =
    booking.depositCents > 0 && (isRefunded || booking.paymentStatus === PaymentStatus.SUCCEEDED) ? { cents: booking.depositCents, isRefunded } : null;
  return sendEmail(
    data.clientEmail,
    renderBookingCancellationEmail(data, { ...opts, onlinePayment }),
    `booking_cancellation_${opts.cancelledBy}`
  );
}

/** Prévient le salon d'une annulation qu'il n'a pas faite lui-même. */
export async function sendProCancellationEmail(
  bookingId: string,
  opts: { cancelledBy: Exclude<CancelledBy, "venue">; reason?: string | null }
): Promise<EmailResult> {
  const [data, to] = await Promise.all([loadBookingEmailData(bookingId), loadProRecipient(bookingId)]);
  if (!data) return { success: false, error: "Réservation introuvable" };
  return sendEmail(to, renderProCancellationEmail(data, opts), `pro_cancellation_${opts.cancelledBy}`);
}

/**
 * Notifie toutes les personnes concernées par une annulation :
 * le client, et le salon si ce n'est pas lui qui a annulé.
 */
export async function sendCancellationEmails(
  bookingId: string,
  opts: { cancelledBy: CancelledBy; reason?: string | null }
) {
  const [client, pro] = await Promise.all([
    sendBookingCancellationEmail(bookingId, opts),
    opts.cancelledBy === "venue"
      ? Promise.resolve(null)
      : sendProCancellationEmail(bookingId, { cancelledBy: opts.cancelledBy, reason: opts.reason }),
  ]);
  return { client, pro };
}

const PAYMENT_LABELS: Record<string, string> = {
  CARD_ONLINE: "Carte bancaire en ligne",
  CARD_TERMINAL: "Carte bancaire (terminal)",
  CASH: "Espèces",
  MIXED: "Paiement combiné",
};

export async function sendReceiptEmail(saleTicketId: string, clientEmail?: string): Promise<EmailResult> {
  const ticket = await db.saleTicket.findUnique({
    where: { id: saleTicketId },
    include: {
      venue: true,
      booking: { include: { items: { include: { service: true } }, customer: true } },
    },
  });
  if (!ticket) return { success: false, error: "Ticket de caisse introuvable" };

  const email = clientEmail || ticket.booking?.clientEmail || ticket.booking?.customer?.email;
  const lines = ticket.booking?.items.length
    ? ticket.booking.items.map((it) => ({ description: it.service.name, quantity: 1, priceCents: it.priceCents }))
    : [{ description: "Prestations", quantity: 1, priceCents: ticket.totalTtcCents }];

  return sendEmail(
    email,
    renderReceiptEmail({
      clientName: ticket.clientName,
      venueName: ticket.venue.name,
      venueAddress: ticket.venue.address,
      venueCity: ticket.venue.city,
      ticketNumber: ticket.ticketNumber,
      date: formatInZone(ticket.createdAt, ticket.venue.timezone).day,
      lines,
      totalTtcCents: ticket.totalTtcCents,
      vatAmountCents: ticket.vatAmountCents,
      paymentMethodText: PAYMENT_LABELS[ticket.paymentMethod] || "Carte bancaire",
    }),
    "receipt"
  );
}
