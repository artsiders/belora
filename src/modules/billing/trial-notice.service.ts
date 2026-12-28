import { db } from "@/lib/db";
import { formatInZone, sendEmail } from "@/lib/email";
import { resolvePaymentMode } from "@/modules/booking/online-payment";
import { renderTrialNoticeEmail } from "@/emails/billing-templates";
import { getPlatformSettings } from "./platform-settings.service";
import { reachedTrialNotices, TRIAL_NOTICE_LEVEL } from "./trial-notice";

const DAY = 24 * 60 * 60 * 1000;
const DEFAULT_CONTACT = "contact@prestalinea.com";

/** Ces e-mails partent en journée, à l'heure du salon. */
function isDaytime(now: Date, timeZone: string): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
  return hour >= 8 && hour < 20;
}

/**
 * Prévient par e-mail les salons en ligne dont l'essai se termine. Appelé toutes les heures.
 * Chaque alerte part une seule fois par date de fin ; un envoi en échec est retenté au passage suivant.
 */
export async function sendTrialNotices(now: Date = new Date()): Promise<number> {
  const setting = await getPlatformSettings();
  const subs = await db.venueSubscription.findMany({
    where: {
      status: "TRIALING",
      isComplimentary: false,
      stripeSubscriptionId: null,
      trialEndsAt: { gte: new Date(now.getTime() - 7 * DAY), lte: new Date(now.getTime() + Math.max(1, setting.trialReminderDays) * DAY) },
      venue: { status: "PUBLISHED" },
    },
    include: { venue: { select: { name: true, timezone: true, owner: { select: { email: true, firstName: true } } } } },
  });

  let sent = 0;
  for (const sub of subs) {
    const { venue } = sub;
    const notice = reachedTrialNotices(sub, setting.trialReminderDays, now).at(-1);
    if (!notice || !isDaytime(now, venue.timezone)) continue;

    const level = TRIAL_NOTICE_LEVEL[notice.kind];
    const previous = { trialNoticeLevel: sub.trialNoticeLevel, trialNoticeFor: sub.trialNoticeFor };
    const sameTrial = sub.trialNoticeFor?.getTime() === sub.trialEndsAt!.getTime();
    if (sameTrial && sub.trialNoticeLevel >= level) continue;

    // Réservé avant l'envoi : deux passages simultanés n'écrivent pas deux fois au salon
    const claimed = await db.venueSubscription.updateMany({
      where: { id: sub.id, trialEndsAt: sub.trialEndsAt, ...previous },
      data: { trialNoticeLevel: level, trialNoticeFor: sub.trialEndsAt },
    });
    if (claimed.count === 0) continue;

    const { day, time } = formatInZone(sub.trialEndsAt!, venue.timezone);
    const email = renderTrialNoticeEmail({
      kind: notice.kind,
      firstName: venue.owner.firstName,
      venueName: venue.name,
      endsOn: `${day} à ${time}`,
      canPayOnline: resolvePaymentMode(setting) !== "OFF",
      contactEmail: setting.salesContactEmail || DEFAULT_CONTACT,
    });
    const result = await sendEmail(venue.owner.email, email, `trial_${notice.kind.toLowerCase()}`);
    if (result.success) sent += 1;
    else await db.venueSubscription.updateMany({ where: { id: sub.id, trialNoticeLevel: level }, data: previous });
  }
  return sent;
}
