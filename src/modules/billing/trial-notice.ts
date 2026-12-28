import type { SubscriptionStatus } from "@prisma/client";

const DAY = 24 * 60 * 60 * 1000;
/** Au-delà, l'annonce « essai terminé » n'a plus d'intérêt. */
const ENDED_WINDOW_DAYS = 7;

export type TrialNoticeKind = "SOON" | "LAST_DAY" | "ENDED";
export const TRIAL_NOTICE_LEVEL: Record<TrialNoticeKind, number> = { SOON: 1, LAST_DAY: 2, ENDED: 3 };

export interface TrialSnapshot {
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  isComplimentary: boolean;
  stripeSubscriptionId: string | null;
  createdAt: Date;
}

export interface TrialNotice {
  kind: TrialNoticeKind;
  at: Date;
}

/**
 * Alertes de fin d'essai déjà atteintes, de la plus ancienne à la plus récente.
 * Aucune pour un forfait offert ou déjà réglé en ligne : rien ne s'arrête pour ce salon.
 */
export function reachedTrialNotices(sub: TrialSnapshot, reminderDays: number, now: Date = new Date()): TrialNotice[] {
  if (sub.status !== "TRIALING" || !sub.trialEndsAt || sub.isComplimentary || sub.stripeSubscriptionId) return [];
  const end = sub.trialEndsAt.getTime();
  if (now.getTime() - end > ENDED_WINDOW_DAYS * DAY) return [];

  const notices: TrialNotice[] = [
    // Réglé sur 1 jour, le premier rappel se confond avec celui du dernier jour
    ...(reminderDays > 1 ? [{ kind: "SOON" as const, at: new Date(end - reminderDays * DAY) }] : []),
    { kind: "LAST_DAY", at: new Date(end - DAY) },
    { kind: "ENDED", at: new Date(end) },
  ];
  // Essai plus court que le délai d'alerte : pas d'alerte dès l'inscription
  return notices.filter((n) => n.at <= now && n.at > sub.createdAt);
}
