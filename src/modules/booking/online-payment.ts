import type { DepositScope, OnlinePaymentMode, PaymentMode, PaymentStatus } from "@prisma/client";
import { isStripeConfigured } from "@/lib/stripe";
import type { PaymentPolicy } from "./booking-policy";

/** Marge laissée à un paiement parti juste avant la fin du délai affiché au client. */
export const PAYMENT_GRACE_MS = 5 * 60_000;

/** Clés installées : le paiement réel peut être ouvert. */
export function livePaymentsReady(): boolean {
  return isStripeConfigured() && Boolean(process.env.STRIPE_WEBHOOK_SECRET);
}

/** Mode réellement appliqué : « réel » sans clés équivaut à fermé. */
export function resolvePaymentMode(setting: { paymentMode: PaymentMode } | null): PaymentMode {
  // Les tests partagent une base : ils choisissent leur mode sans toucher au réglage commun
  const mode = process.env.NODE_ENV === "test" ? ((process.env.PAYMENT_MODE as PaymentMode) ?? "OFF") : (setting?.paymentMode ?? "OFF");
  return mode === "LIVE" && !livePaymentsReady() ? "OFF" : mode;
}

interface PayingVenue {
  onlinePaymentMode: OnlinePaymentMode;
  depositScope: DepositScope;
  depositPercentage: number;
  stripeAccountId: string | null;
  stripeChargesEnabled: boolean;
  activity: { isHealth: boolean } | null;
}

/** Le salon peut-il recevoir l'argent payé en ligne ? */
export function canReceivePayouts(venue: Pick<PayingVenue, "stripeAccountId" | "stripeChargesEnabled">): boolean {
  return Boolean(venue.stripeAccountId && !venue.stripeAccountId.startsWith("acct_mock_") && venue.stripeChargesEnabled);
}

/** Règle du salon, ou « rien en ligne » si le paiement est fermé ou si l'argent ne peut pas lui être versé. */
export function venuePaymentPolicy(venue: PayingVenue, mode: PaymentMode): PaymentPolicy {
  const isOpen = !venue.activity?.isHealth && (mode === "TEST" || (mode === "LIVE" && canReceivePayouts(venue)));
  return { mode: isOpen ? venue.onlinePaymentMode : "NONE", scope: venue.depositScope, depositPercentage: venue.depositPercentage };
}

/** Somme réellement encaissée en ligne : un acompte demandé mais non payé compte pour zéro. */
export function paidOnlineCents(booking: { depositCents: number; paymentStatus: PaymentStatus }): number {
  return booking.paymentStatus === "SUCCEEDED" ? booking.depositCents : 0;
}

/** Rendez-vous qui prennent une place : ni annulés, ni en attente d'un paiement dont le délai est passé. */
export function occupyingBookingWhere(now: Date = new Date()) {
  return {
    OR: [
      { status: { notIn: ["CANCELLED" as const, "PENDING_PAYMENT" as const] } },
      { status: "PENDING_PAYMENT" as const, OR: [{ paymentExpiresAt: null }, { paymentExpiresAt: { gt: new Date(now.getTime() - PAYMENT_GRACE_MS) } }] },
    ],
  };
}
