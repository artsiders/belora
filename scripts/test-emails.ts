/**
 * Prévisualise ou envoie tous les e-mails transactionnels avec des données d'exemple.
 *
 *   pnpm exec tsx scripts/test-emails.ts --preview ./tmp-emails   # écrit les fichiers HTML
 *   pnpm exec tsx scripts/test-emails.ts --send vous@exemple.com   # envoie via Resend
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  renderBookingConfirmationEmail,
  renderBookingReminderEmail,
  renderBookingCancellationEmail,
  renderProNewBookingEmail,
  renderReceiptEmail,
  renderProCancellationEmail,
  type BookingEmailData,
} from "../src/emails/templates";
import { sendEmail } from "../src/lib/email";

const booking: BookingEmailData = {
  reference: "PRS-4F82K",
  venueName: "L'Atelier Botanique",
  venueSlug: "atelier-botanique-paris",
  venueAddress: "12 rue de Seine",
  venueCity: "Paris",
  venuePhone: "01 42 00 00 00",
  staffName: "Camille",
  clientName: "Léa Martin",
  clientEmail: "lea.martin@example.com",
  clientPhone: "06 12 34 56 78",
  dateFormatted: "mardi 16 décembre 2026",
  timeFormatted: "14h30",
  services: [
    { name: "Soin visage éclat", durationMinutes: 60, priceCents: 8500 },
    { name: "Massage crânien", durationMinutes: 20, priceCents: 2550 },
  ],
  totalPriceCents: 11050,
  paidOnlineCents: 3000,
  remainingCents: 8050,
  cancellationDelayHours: 24,
};

const emails = {
  "1-confirmation": renderBookingConfirmationEmail(booking),
  "2-rappel": renderBookingReminderEmail(booking),
  "3a-annulation-par-client": renderBookingCancellationEmail(booking, { cancelledBy: "client", onlinePayment: { cents: 2500, isRefunded: true } }),
  "3b-annulation-par-salon": renderBookingCancellationEmail(booking, {
    cancelledBy: "venue",
    reason: "Camille est malheureusement absente ce jour-là.",
    onlinePayment: { cents: 2500, isRefunded: true },
  }),
  "3c-annulation-par-prestalinea": renderBookingCancellationEmail(booking, { cancelledBy: "platform", onlinePayment: null }),
  "4b-pro-annulation-client": renderProCancellationEmail(booking, { cancelledBy: "client", reason: "Imprévu professionnel" }),
  "4-pro-nouveau-rdv": renderProNewBookingEmail(booking),
  "5-ticket": renderReceiptEmail({
    clientName: booking.clientName,
    venueName: booking.venueName,
    venueAddress: booking.venueAddress,
    venueCity: booking.venueCity,
    ticketNumber: "T-2026-0142",
    date: booking.dateFormatted,
    lines: booking.services.map((s) => ({ description: s.name, quantity: 1, priceCents: s.priceCents })),
    totalTtcCents: 11050,
    vatAmountCents: 1842,
    paymentMethodText: "Carte bancaire (terminal)",
  }),
};

async function main() {
  const [mode, target] = process.argv.slice(2);
  if (mode === "--preview" && target) {
    mkdirSync(target, { recursive: true });
    for (const [name, email] of Object.entries(emails)) writeFileSync(join(target, `${name}.html`), email.html);
    console.log(`${Object.keys(emails).length} aperçus écrits dans ${target}`);
    return;
  }
  if (mode === "--send" && target) {
    for (const [name, email] of Object.entries(emails)) {
      const result = await sendEmail(target, { ...email, subject: `[Test] ${email.subject}` }, `test_${name}`);
      console.log(name, result);
    }
    return;
  }
  console.log("Usage : --preview <dossier> | --send <adresse>");
  process.exit(1);
}

main();
