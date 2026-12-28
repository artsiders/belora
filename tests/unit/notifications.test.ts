import { describe, it, expect } from "vitest";
import {
  renderBookingConfirmationEmail,
  renderProNewBookingEmail,
  renderBookingReminderEmail,
  renderBookingCancellationEmail,
  renderReceiptEmail,
  renderProCancellationEmail,
  type BookingEmailData,
} from "@/emails/templates";
import { normalizePhoneNumber, sendBookingReminderSms } from "@/lib/sms";

describe("Sprint 6 - Templates E-mails & Notifications SMS", () => {
  const sampleData: BookingEmailData = {
    reference: "PRS-12345",
    venueName: "L’Atelier Botanique",
    venueAddress: "18 Rue de Turenne",
    venueCity: "Paris",
    venuePhone: "01 42 68 90 12",
    staffName: "Hélène de Valois",
    clientName: "Claire Dumont",
    clientEmail: "claire@example.com",
    clientPhone: "06 12 34 56 78",
    dateFormatted: "mardi 24 novembre 2026",
    timeFormatted: "14h00",
    services: [
      { name: "Soin Végétal Profond", durationMinutes: 60, priceCents: 8500 },
      { name: "Coupe Signature", durationMinutes: 30, priceCents: 4550 },
    ],
    totalPriceCents: 13050,
    paidOnlineCents: 3900,
    remainingCents: 9150,
    cancellationDelayHours: 48,
  };
  const noEmoji = /[\u{1F300}-\u{1F9FF}]/u;

  it("confirmation : en-tête, pied de page, montants en centimes et délai d'annulation du salon", () => {
    const { subject, html } = renderBookingConfirmationEmail(sampleData);

    expect(subject).toBe("Rendez-vous confirmé chez L’Atelier Botanique le mardi 24 novembre 2026");
    expect(html).toContain("/images/logos/prestalinea-email.png");
    expect(html).toContain("contact@prestalinea.com");
    expect(html).toContain("Claire Dumont");
    expect(html).toContain("Hélène de Valois");
    expect(html).toContain("85,00&nbsp;€");
    expect(html).toContain("45,50&nbsp;€");
    expect(html).toContain("130,50&nbsp;€");
    expect(html).toContain("91,50&nbsp;€");
    expect(html).toContain("au moins 48 h avant");
    expect(html).not.toMatch(noEmoji);
  });

  it("échappe les données saisies par les clients", () => {
    const { html } = renderBookingConfirmationEmail({ ...sampleData, clientName: '<script>alert("x")</script>' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("alerte pro : coordonnées client et liens vers l'espace pro", () => {
    const { subject, html } = renderProNewBookingEmail(sampleData);

    expect(subject).toBe("Nouveau rendez-vous : Claire Dumont, mardi 24 novembre 2026 à 14h00");
    expect(html).toContain("06 12 34 56 78");
    expect(html).toContain("claire@example.com");
    expect(html).toContain("/pro/agenda");
    expect(html).toContain("vous gérez un établissement");
    expect(html).not.toMatch(noEmoji);
  });

  it("rappel : date explicite, jamais « demain » codé en dur", () => {
    const { subject, html } = renderBookingReminderEmail(sampleData);

    expect(subject).toBe("Rappel : rendez-vous le mardi 24 novembre 2026 à 14h00 chez L’Atelier Botanique");
    expect(html).toContain("18 Rue de Turenne");
    expect(html).not.toContain("demain");
  });

  it("annulation par le client : confirmation sobre, lien de nouvelle réservation", () => {
    const { subject, html } = renderBookingCancellationEmail(
      { ...sampleData, venueSlug: "atelier-botanique" },
      { cancelledBy: "client", reason: "Imprévu professionnel", onlinePayment: { cents: 3900, isRefunded: false } }
    );

    expect(subject).toBe("Rendez-vous annulé chez L’Atelier Botanique");
    expect(html).toContain("comme demandé");
    expect(html).toContain("Imprévu professionnel");
    expect(html).toContain("le salon garde les <strong>39,00&nbsp;€");
    expect(html).toContain("/venue/atelier-botanique");
  });

  it("annulation par le salon : excuses, remboursement intégral, autre créneau", () => {
    const { subject, html } = renderBookingCancellationEmail(sampleData, {
      cancelledBy: "venue",
      onlinePayment: { cents: 3900, isRefunded: true },
    });

    expect(subject).toBe("Votre rendez-vous chez L’Atelier Botanique est annulé");
    expect(html).toContain("Le salon a dû annuler votre rendez-vous");
    expect(html).toContain("<strong>39,00&nbsp;€</strong> payés en ligne vous sont remboursés");
    expect(html).toContain("Choisir un autre créneau");
    expect(html).not.toContain("Motif");
  });

  it("annulation par Prestalinea : client informé avec contact support", () => {
    const { html } = renderBookingCancellationEmail(sampleData, { cancelledBy: "platform", onlinePayment: null });
    expect(html).toContain("l'équipe Prestalinea a annulé");
    expect(html).not.toContain("remboursé");
  });

  it("annulation côté pro : le salon est prévenu que le créneau est libéré", () => {
    const { subject, html } = renderProCancellationEmail(sampleData, { cancelledBy: "client", reason: "Malade" });
    expect(subject).toBe("Rendez-vous annulé : Claire Dumont, mardi 24 novembre 2026 à 14h00");
    expect(html).toContain("Le client a annulé");
    expect(html).toContain("de nouveau disponible");
    expect(html).toContain("Malade");
    expect(html).toContain("/pro/agenda");
  });

  it("ticket de caisse : lignes, total TTC et TVA", () => {
    const { subject, html } = renderReceiptEmail({
      clientName: "Claire Dumont",
      venueName: "L’Atelier Botanique",
      venueAddress: "18 Rue de Turenne",
      venueCity: "Paris",
      ticketNumber: "T-2026-0001",
      date: "24 novembre 2026",
      lines: [{ description: "Soin Végétal", quantity: 1, priceCents: 8500 }],
      totalTtcCents: 8500,
      vatAmountCents: 1417,
      paymentMethodText: "Carte bancaire",
    });

    expect(subject).toContain("T-2026-0001");
    expect(html).toContain("Ticket n° T-2026-0001");
    expect(html).toContain("Total TTC");
    expect(html).toContain("14,17&nbsp;€");
  });

  it("normalizePhoneNumber handles French numbers cleanly", () => {
    expect(normalizePhoneNumber("06 12 34 56 78")).toBe("+33612345678");
    expect(normalizePhoneNumber("0712345678")).toBe("+33712345678");
    expect(normalizePhoneNumber("+33612345678")).toBe("+33612345678");
    expect(normalizePhoneNumber("33612345678")).toBe("+33612345678");
  });

  it("sendBookingReminderSms formats concise and sober SMS", async () => {
    const res = await sendBookingReminderSms({
      recipientPhone: "06 12 34 56 78",
      venueName: "L'Atelier Botanique",
      staffName: "Hélène",
      dateText: "demain",
      timeText: "14h00",
      address: "18 rue de Turenne Paris",
    });

    expect(res.success).toBe(true);
    expect(res.content).toBe(
      "Rappel Prestalinea : Votre rdv chez L'Atelier Botanique est demain à 14h00 avec Hélène. Adresse : 18 rue de Turenne Paris."
    );
    expect(res.recipient).toBe("+33612345678");
    expect(res.content).not.toMatch(/[\u{1F300}-\u{1F9FF}]/u);
  });
});
