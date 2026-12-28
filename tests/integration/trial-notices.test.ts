import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as email from "@/lib/email";
import { sendTrialNotices } from "@/modules/billing/trial-notice.service";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { getProNotifications } from "@/modules/pro/notifications.service";

const slug = `essai-${Date.now()}`;
const DAY = 86_400_000;
// 15 juin 2031 à midi, heure de Paris : loin des autres données
const noon = new Date("2031-06-15T10:00:00Z");
let ownerId: string;
let venueId: string;
let reminderDays: number;

const send = vi.spyOn(email, "sendEmail");
const mine = () => send.mock.calls.filter(([to]) => to === `${slug}@yopmail.com`).map(([, , tag]) => tag);
const setTrial = (trialEndsAt: Date) =>
  db.venueSubscription.update({ where: { venueId }, data: { trialEndsAt, createdAt: new Date(trialEndsAt.getTime() - 14 * DAY), trialNoticeLevel: 0, trialNoticeFor: null } });

beforeAll(async () => {
  reminderDays = (await getPlatformSettings()).trialReminderDays;
  const plan = await db.subscriptionPlan.findFirstOrThrow();
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, firstName: "Zoé", lastName: "B", role: "PRO" } })).id;
  venueId = (await db.venue.create({
    data: { slug, name: "Essai", address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 0, longitude: 0, ownerId, status: "PUBLISHED", subscription: { create: { planId: plan.id } } },
  })).id;
});
beforeEach(() => send.mockClear());
afterAll(async () => {
  send.mockRestore();
  if (!venueId) return;
  await db.venue.delete({ where: { id: venueId } });
  await db.user.delete({ where: { id: ownerId } });
});

describe("E-mails de fin d'essai", () => {
  it("envoie chaque alerte une seule fois, et recommence après une prolongation", async () => {
    const end = new Date(noon.getTime() + reminderDays * DAY - 3_600_000);
    await setTrial(end);
    await sendTrialNotices(noon);
    await sendTrialNotices(noon);
    expect(mine()).toEqual(["trial_soon"]);

    await sendTrialNotices(new Date(noon.getTime() + (reminderDays - 1) * DAY));
    await sendTrialNotices(new Date(noon.getTime() + reminderDays * DAY));
    expect(mine()).toEqual(["trial_soon", "trial_last_day", "trial_ended"]);

    const later = new Date(noon.getTime() + reminderDays * DAY);
    await db.venueSubscription.update({ where: { venueId }, data: { trialEndsAt: new Date(later.getTime() + reminderDays * DAY - 3_600_000) } });
    await sendTrialNotices(later);
    expect(mine().at(-1)).toBe("trial_soon");
    expect(mine()).toHaveLength(4);
  });

  it("n'écrit pas la nuit", async () => {
    await setTrial(new Date(noon.getTime() + DAY / 2));
    await sendTrialNotices(new Date("2031-06-15T01:00:00Z"));
    expect(mine()).toEqual([]);
  });

  it("n'écrit qu'une fois quand deux passages se croisent", async () => {
    await setTrial(new Date(noon.getTime() + DAY / 2));
    await Promise.all([sendTrialNotices(noon), sendTrialNotices(noon)]);
    expect(mine()).toEqual(["trial_last_day"]);
  });

  it("retente après un échec d'envoi", async () => {
    await setTrial(new Date(noon.getTime() + DAY / 2));
    send.mockResolvedValueOnce({ success: false, error: "panne" });
    await sendTrialNotices(noon);
    await sendTrialNotices(noon);
    await sendTrialNotices(noon);
    expect(mine()).toHaveLength(2);
  });

  it("affiche seulement la dernière alerte dans la cloche", async () => {
    await setTrial(new Date(Date.now() + DAY / 2));
    const { items } = await getProNotifications(venueId, ownerId);
    expect(items.map((i) => i.title)).toEqual(["Dernier jour d'essai"]);
    expect(items[0].href).toBe("/pro/settings/subscription");
  });
});
