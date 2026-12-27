import type { PaymentStatus } from "@prisma/client";

/**
 * Le client peut-il payer en ligne ? Non tant que l'écran de paiement n'existe pas :
 * les rendez-vous sont alors confirmés directement, et tout se règle au salon.
 */
export function isOnlinePaymentOpen(): boolean {
  return process.env.ONLINE_PAYMENTS_ENABLED === "true";
}

/** Somme réellement encaissée en ligne : un acompte demandé mais non payé compte pour zéro. */
export function paidOnlineCents(booking: { depositCents: number; paymentStatus: PaymentStatus }): number {
  return booking.paymentStatus === "SUCCEEDED" ? booking.depositCents : 0;
}
