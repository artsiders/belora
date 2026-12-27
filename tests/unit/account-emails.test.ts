import { describe, it, expect } from "vitest";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderPasswordChangedEmail,
  renderProInvitationEmail,
} from "@/emails/account-templates";

const noEmoji = /[\u{1F300}-\u{1F9FF}]/u;

describe("E-mails de compte", () => {
  it("vérification client : lien à usage unique, validité, mention si non demandé", () => {
    const { subject, html } = renderEmailVerificationEmail({ firstName: "Léa", token: "tok_abc", validityMinutes: 2880, isPro: false });
    expect(subject).toBe("Bienvenue sur Prestalinea : confirmez votre e-mail");
    expect(html).toContain("/verify-email?token=tok_abc");
    expect(html).toContain("valable 2 jours");
    expect(html).toContain("Ignorez simplement cet e-mail");
    expect(html).not.toMatch(noEmoji);
  });

  it("vérification pro : objet et pied de page pro", () => {
    const { subject, html } = renderEmailVerificationEmail({ firstName: "Marc", token: "t", validityMinutes: 2880, isPro: true });
    expect(subject).toContain("Prestalinea Pro");
    expect(html).toContain("vous gérez un établissement");
  });

  it("réinitialisation : lien, validité d'une heure, rassure si non demandé", () => {
    const { html } = renderPasswordResetEmail({ firstName: "Léa", token: "reset+/=", validityMinutes: 60 });
    expect(html).toContain("/reset-password?token=reset%2B%2F%3D");
    expect(html).toContain("valable 1 heure");
    expect(html).toContain("votre mot de passe actuel reste valable");
  });

  it("alerte de changement : rappelle le compte et la marche à suivre", () => {
    const { subject, html } = renderPasswordChangedEmail({ firstName: "Léa", email: "lea@example.com", changedAt: "15 décembre 2026 à 10:00" });
    expect(subject).toBe("Votre mot de passe Prestalinea a été modifié");
    expect(html).toContain("lea@example.com");
    expect(html).toContain("/forgot-password");
  });

  it("invitation pro : nom du salon échappé, lien d'activation 7 jours", () => {
    const { subject, html } = renderProInvitationEmail({ firstName: "Marc", venueName: "Salon <b>X</b>", token: "inv", validityMinutes: 10080 });
    expect(subject).toContain("Salon <b>X</b>");
    expect(html).toContain("Salon &lt;b&gt;X&lt;/b&gt;");
    expect(html).toContain("/reset-password?token=inv");
    expect(html).toContain("valable 7 jours");
  });
});
