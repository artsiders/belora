import { NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe";
import { db } from "@/lib/db";
import { confirmBookingPayment } from "@/modules/booking/payment.service";
import type Stripe from "stripe";
import { isTestIdentityFallbackAllowed } from "@/lib/test-identity";
import { markSubscriptionPastDue, syncStripeSubscription } from "@/modules/billing/subscription.service";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("stripe-signature");

    let event: Stripe.Event;

    if (isStripeConfigured() && webhookSecret && signature) {
      try {
        event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
      } catch (err: any) {
        console.error("Stripe webhook signature verification failed:", err?.message);
        return NextResponse.json({ error: "Signature de webhook invalide." }, { status: 400 });
      }
    } else if (!isTestIdentityFallbackAllowed()) {
      // Sans signature vérifiable, aucun événement n'est accepté (sinon falsifiable)
      return NextResponse.json({ error: "Signature de webhook manquante." }, { status: 400 });
    } else {
      // Tests automatisés uniquement
      try {
        event = JSON.parse(rawBody) as Stripe.Event;
      } catch {
        return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
      }
    }

    // Traitement des événements Stripe
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        const bookingId = paymentIntent.metadata?.bookingId;
        if (bookingId) await confirmBookingPayment(bookingId, paymentIntent.id);
        break;
      }

      // Carte refusée : le client peut réessayer, le créneau reste gardé jusqu'à la fin du délai
      case "payment_intent.payment_failed":
        break;

      case "account.updated": {
        const account = event.data.object as Stripe.Account;
        await db.venue.updateMany({ where: { stripeAccountId: account.id }, data: { stripeChargesEnabled: account.charges_enabled } });
        break;
      }

      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription" && typeof session.subscription === "string") {
          const subscription = await stripe.subscriptions.retrieve(session.subscription);
          await syncStripeSubscription(subscription);
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        await syncStripeSubscription(event.data.object as Stripe.Subscription);
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null };
        const subscriptionId =
          typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
        if (subscriptionId) await markSubscriptionPastDue(subscriptionId);
        break;
      }

      default:
        // Événement ignoré
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      String((err as any).digest).startsWith("NEXT_PRERENDER")
    ) {
      throw err;
    }
    console.error("Stripe webhook processing error:", err);
    return NextResponse.json(
      { error: "Erreur lors du traitement du webhook." },
      { status: 500 }
    );
  }
}
