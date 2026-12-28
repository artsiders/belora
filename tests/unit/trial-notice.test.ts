import { describe, expect, it } from "vitest";
import { renderTrialNoticeEmail } from "@/emails/billing-templates";
import { reachedTrialNotices, type TrialSnapshot } from "@/modules/billing/trial-notice";

const end = new Date("2027-01-15T14:00:00Z");
const before = (days: number) => new Date(end.getTime() - days * 86_400_000);
const trial: TrialSnapshot = { status: "TRIALING", trialEndsAt: end, isComplimentary: false, stripeSubscriptionId: null, createdAt: before(14) };
const last = (sub: TrialSnapshot, now: Date, days = 3) => reachedTrialNotices(sub, days, now).at(-1)?.kind;

describe("Alertes de fin d'essai", () => {
  it("prévient avant, le dernier jour, puis à la fin", () => {
    expect(last(trial, before(4))).toBeUndefined();
    expect(last(trial, before(3))).toBe("SOON");
    expect(last(trial, before(0.5))).toBe("LAST_DAY");
    expect(last(trial, before(-0.1))).toBe("ENDED");
    expect(last(trial, before(-8))).toBeUndefined();
  });

  it("respecte le délai réglé", () => {
    expect(last(trial, before(6), 7)).toBe("SOON");
    expect(last(trial, before(2), 1)).toBeUndefined();
  });

  it("ne dit rien si rien ne s'arrête, ni dès l'inscription à un essai court", () => {
    const now = before(1);
    expect(last({ ...trial, isComplimentary: true }, now)).toBeUndefined();
    expect(last({ ...trial, stripeSubscriptionId: "sub_1" }, now)).toBeUndefined();
    expect(last({ ...trial, status: "ACTIVE" }, now)).toBeUndefined();
    expect(last({ ...trial, createdAt: before(2) }, before(2))).toBeUndefined();
  });

  it("adapte l'e-mail au paiement en ligne et échappe le nom du salon", () => {
    const input = { kind: "SOON" as const, firstName: "", venueName: "Salon <b>X</b>", endsOn: "vendredi 15 janvier 2027 à 15h00", contactEmail: "aide@exemple.fr" };
    const manual = renderTrialNoticeEmail({ ...input, canPayOnline: false }).html;
    expect(manual).toContain("mailto:aide@exemple.fr");
    expect(manual).toContain("Salon &lt;b&gt;X&lt;/b&gt;");
    expect(manual).toContain("/pro/settings/subscription");
    expect(renderTrialNoticeEmail({ ...input, canPayOnline: true }).html).not.toContain("mailto:aide@exemple.fr");
  });
});
