import Stripe from "stripe";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || "sk_test_mock_belora_development_key";

export const stripe = new Stripe(stripeSecretKey, {
  apiVersion: "2026-03-25.acacia" as any,
  typescript: true,
});

export const isStripeConfigured = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  return Boolean(key && !key.includes("mock") && key.startsWith("sk_"));
};

interface BookingCheckoutParams {
  bookingId: string;
  venueId: string;
  amountCents: number;
  currency: string;
  customerEmail: string | null;
  label: string;
  destinationAccountId: string;
  applicationFeeCents: number;
  returnUrl: string;
}

/** Page de paiement hébergée : aucun numéro de carte ne passe par Prestalinea. */
export async function createBookingCheckout(p: BookingCheckoutParams): Promise<string> {
  const metadata = { bookingId: p.bookingId, venueId: p.venueId };
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    customer_email: p.customerEmail ?? undefined,
    line_items: [{ quantity: 1, price_data: { currency: p.currency.toLowerCase(), unit_amount: p.amountCents, product_data: { name: p.label } } }],
    metadata,
    payment_intent_data: {
      metadata,
      transfer_data: { destination: p.destinationAccountId },
      ...(p.applicationFeeCents > 0 && { application_fee_amount: Math.min(p.applicationFeeCents, p.amountCents) }),
    },
    success_url: `${p.returnUrl}?checkout=success`,
    cancel_url: `${p.returnUrl}?checkout=canceled`,
  });
  if (!session.url) throw new Error("Page de paiement indisponible.");
  return session.url;
}

export async function createConnectedAccount(venueId: string, email: string, businessName: string) {
  const account = await stripe.accounts.create({
    type: "express",
    country: "FR",
    email,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    metadata: {
      venueId,
    },
    business_profile: {
      name: businessName,
      mcc: "7230", // Barber and Beauty Shops
    },
  });

  return account;
}

export async function createAccountLink(accountId: string, returnUrl: string, refreshUrl: string) {
  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: "account_onboarding",
  });

  return accountLink;
}

export async function refundPaymentIntent(
  paymentIntentId: string,
  amountCents?: number,
  isTransferred = false
) {
  if (!isStripeConfigured() || paymentIntentId.startsWith("pi_mock_")) {
    return {
      id: `re_mock_${Date.now()}`,
      status: "succeeded",
      amount: amountCents,
      isMock: true,
    };
  }

  const refund = await stripe.refunds.create({
    payment_intent: paymentIntentId,
    ...(amountCents ? { amount: amountCents } : {}),
    // Versé au salon : la somme est reprise sur son compte, commission comprise
    ...(isTransferred && { reverse_transfer: true, refund_application_fee: true }),
  });

  return refund;
}
