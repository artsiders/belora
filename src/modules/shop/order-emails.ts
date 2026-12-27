import { db } from "@/lib/db";
import { formatInZone, sendEmail, type EmailResult } from "@/lib/email";
import {
  EMAIL_COLORS, appUrl, emailButton, emailCard, emailHeading, emailParagraph, emailRows, emailSectionTitle, esc, renderEmailLayout,
} from "@/emails/layout";
import { formatEuros } from "@/emails/templates";
import { resolveVenueShopSettings, type VenueShopSettings } from "./settings";
import { getPlatformShopSettings } from "./shop.service";

export type OrderEmailKind =
  | "RECEIVED" | "CONFIRMED" | "READY" | "REMINDER" | "EXPIRED" | "CANCELLED_BY_VENUE" | "CANCELLED_WITH_BOOKING"
  | "VENUE_NEW" | "VENUE_CANCELLED";

interface CopyInput {
  venue: string;
  client: string;
  reference: string;
  pickup: string;
  until: string;
}

/** Les valeurs reçues sont déjà échappées pour le HTML. */
const COPY: Record<OrderEmailKind, { subject: (d: CopyInput) => string; heading: string; intro: (d: CopyInput) => string }> = {
  RECEIVED: {
    subject: (d) => `Commande ${d.reference} transmise à ${d.venue}`,
    heading: "Votre commande est transmise",
    intro: (d) => `Bonjour ${d.client}, <strong>${d.venue}</strong> doit encore confirmer votre commande. Vous recevrez un e-mail dès que c'est fait.`,
  },
  CONFIRMED: {
    subject: (d) => `Commande ${d.reference} confirmée chez ${d.venue}`,
    heading: "Votre commande est confirmée",
    intro: (d) => `Bonjour ${d.client}, <strong>${d.venue}</strong> met vos produits de côté. Vous les réglerez au salon, au moment du retrait.`,
  },
  READY: {
    subject: (d) => `Votre commande ${d.reference} est prête`,
    heading: "Votre commande est prête",
    intro: (d) => `Bonjour ${d.client}, vos produits vous attendent chez <strong>${d.venue}</strong> jusqu'au <strong>${d.until}</strong>.`,
  },
  REMINDER: {
    subject: (d) => `Votre commande vous attend jusqu'au ${d.until}`,
    heading: "N'oubliez pas votre commande",
    intro: (d) => `Bonjour ${d.client}, <strong>${d.venue}</strong> garde vos produits jusqu'au <strong>${d.until}</strong>. Ensuite, ils seront remis en vente.`,
  },
  EXPIRED: {
    subject: (d) => `Commande ${d.reference} non retirée`,
    heading: "Votre commande a expiré",
    intro: (d) => `Bonjour ${d.client}, votre commande chez <strong>${d.venue}</strong> n'a pas été retirée à temps. Les produits ont été remis en vente et rien ne vous est demandé.`,
  },
  CANCELLED_BY_VENUE: {
    subject: (d) => `Commande ${d.reference} annulée par ${d.venue}`,
    heading: "Le salon a annulé votre commande",
    intro: (d) => `Bonjour ${d.client}, <strong>${d.venue}</strong> ne peut pas honorer votre commande. Rien ne vous a été débité.`,
  },
  CANCELLED_WITH_BOOKING: {
    subject: (d) => `Commande ${d.reference} annulée`,
    heading: "Votre commande est annulée",
    intro: (d) => `Bonjour ${d.client}, votre rendez-vous chez <strong>${d.venue}</strong> étant annulé, la commande à retirer ce jour-là l'est aussi. Rien ne vous a été débité.`,
  },
  VENUE_NEW: {
    subject: (d) => `Nouvelle commande ${d.reference} : ${d.client}`,
    heading: "Nouvelle commande à préparer",
    intro: (d) => `<strong>${d.client}</strong> a réservé des produits, à retirer ${d.pickup}.`,
  },
  VENUE_CANCELLED: {
    subject: (d) => `Commande ${d.reference} annulée par le client`,
    heading: "Commande annulée par le client",
    intro: (d) => `<strong>${d.client}</strong> a annulé sa commande. Les produits sont de nouveau en vente.`,
  },
};

const isEnabled = (kind: OrderEmailKind, s: VenueShopSettings) =>
  kind.startsWith("VENUE_") ? s.notifyVenue
  : kind === "RECEIVED" || kind === "CONFIRMED" ? s.emailOnConfirm
  : kind === "READY" ? s.emailOnReady
  : kind === "REMINDER" ? s.emailExpiryReminder
  : true;

export async function sendOrderEmail(orderId: string, kind: OrderEmailKind): Promise<EmailResult> {
  const order = await db.productOrder.findUnique({
    where: { id: orderId },
    include: {
      lines: true,
      venue: { include: { owner: { select: { email: true } } } },
      booking: { include: { items: { orderBy: { startTime: "asc" }, take: 1 } } },
    },
  });
  if (!order) return { success: false, error: "Commande introuvable" };
  const { venue } = order;
  const settings = resolveVenueShopSettings(await getPlatformShopSettings(), venue.shopSettings);
  const forVenue = kind.startsWith("VENUE_");
  const to = forVenue ? settings.notifyEmail || venue.email || venue.owner.email : order.clientEmail;
  if (!isEnabled(kind, settings) || !to) return { success: false, error: "Envoi désactivé ou adresse absente" };

  const start = order.booking?.items[0]?.startTime;
  const from = formatInZone(start ?? order.pickupFrom, venue.timezone);
  const pickup = start ? `pendant le rendez-vous du ${from.day} à ${from.time}` : `à partir du ${from.day}`;
  const until = formatInZone(order.expiresAt, venue.timezone).day;
  const raw: CopyInput = { venue: venue.name, client: order.clientName, reference: order.reference, pickup, until };
  const safe = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, esc(v)])) as unknown as CopyInput;

  const copy = COPY[kind];
  const isClosed = ["EXPIRED", "CANCELLED_BY_VENUE", "CANCELLED_WITH_BOOKING", "VENUE_CANCELLED"].includes(kind);
  const small = (text: string) => `<p style="margin:4px 0 0 0;font-size:14px;line-height:1.5;color:${EMAIL_COLORS.muted};">${text}</p>`;
  const strong = (text: string) => `<p style="margin:0;font-size:16px;font-weight:700;color:${EMAIL_COLORS.ink};">${text}</p>`;

  const body = [
    emailHeading(copy.heading),
    emailParagraph(copy.intro(safe)),
    order.closeReason && kind !== "CANCELLED_WITH_BOOKING" ? emailCard(small(`<strong>Motif :</strong> ${esc(order.closeReason)}`)) : "",
    forVenue
      ? emailCard(strong(safe.client) + small(esc(order.clientPhone)) + (order.note ? small(`« ${esc(order.note)} »`) : ""), { accent: true })
      : emailCard(
          strong(safe.venue) +
            small(`${esc(venue.address)}, ${esc(venue.postalCode)} ${esc(venue.city)}`) +
            (venue.phone ? small(esc(venue.phone)) : "") +
            (!isClosed && settings.pickupInstructions ? small(esc(settings.pickupInstructions)) : ""),
          { accent: true }
        ),
    emailSectionTitle("Produits"),
    emailRows(
      order.lines.map((l) => ({ label: `${esc(l.name)} &times; ${l.quantity}`, value: formatEuros(l.unitPriceCents * l.quantity) })),
      { separated: true }
    ),
    emailRows([
      { label: isClosed ? "Total" : "À régler au salon", value: formatEuros(order.totalCents), strong: true, highlight: true },
      ...(isClosed ? [] : [{ label: "Retrait", value: esc(start ? `${from.day}, ${from.time}` : `Dès le ${from.day}`) }, { label: "Gardée jusqu'au", value: safe.until }]),
    ]),
    forVenue
      ? emailButton("Voir les commandes", appUrl("/pro/orders"))
      : isClosed
        ? emailButton("Revenir à la boutique", appUrl(`/venue/${venue.slug}/shop`))
        : emailButton("Suivre ma commande", appUrl(`/order/${order.publicToken}`)),
  ].join("");

  const subject = copy.subject(raw);
  return sendEmail(
    to,
    { subject, html: renderEmailLayout({ title: subject, preheader: `${order.reference} — ${formatEuros(order.totalCents)}`, body, audience: forVenue ? "pro" : "client" }) },
    `shop_${kind.toLowerCase()}`
  );
}
