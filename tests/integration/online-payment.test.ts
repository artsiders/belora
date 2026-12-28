import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { POST as createBookingRoute } from "@/app/api/bookings/route";
import { POST as webhook } from "@/app/api/webhooks/stripe/route";
import { DELETE as abandon, GET as readPayment, POST as pay } from "@/app/api/payments/[token]/route";
import { db } from "@/lib/db";
import { cancelBookingByCustomer, getCustomerBookings } from "@/modules/account/account.service";
import { advanceSimulatedSubscriptions, createSubscriptionCheckout, setSubscriptionRenewal, simulateRenewalPayment } from "@/modules/billing/subscription.service";
import { venuePaymentPolicy } from "@/modules/booking/online-payment";
import { releaseUnpaidBookings } from "@/modules/booking/payment.service";
import { getProAppointments, updateProAppointment } from "@/modules/pro/pro-agenda.service";

const slug = `paiement-${Date.now()}`;
const email = `lea-${slug}@yopmail.com`;
const ids = { owner: "", venue: "", service: "", staff: "", plan: "" };
const week = [0, 1, 2, 3, 4, 5, 6];
let hour = 7;

const inDays = (days: number, h: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setUTCHours(h, 0, 0, 0);
  return d;
};
const ctx = (token: string) => ({ params: Promise.resolve({ token }) });
const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const byId = (id: string) => db.booking.findUniqueOrThrow({ where: { id } });

async function book(start = inDays(4, ++hour)) {
  const res = await createBookingRoute(
    request({ venueId: ids.venue, serviceIds: [ids.service], staffId: ids.staff, startTime: start.toISOString(), clientName: "Léa Test", clientPhone: "0611223344", clientEmail: email }),
  );
  const data = await res.json();
  return { status: res.status, id: data.booking?.id as string, token: (data.paymentUrl as string)?.replace("/pay/", ""), data, start };
}
const lateBy = (id: string, minutes: number) => db.booking.update({ where: { id }, data: { paymentExpiresAt: new Date(Date.now() - minutes * 60_000) } });
const paymentReceived = (bookingId: string, intent: string) =>
  webhook(request({ type: "payment_intent.succeeded", data: { object: { id: intent, metadata: { bookingId } } } }));

beforeAll(async () => {
  process.env.PAYMENT_MODE = "TEST";
  ids.owner = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  const venue = await db.venue.create({
    data: {
      slug, name: "Salon Paiement", address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 0, longitude: 0, ownerId: ids.owner,
      onlinePaymentMode: "DEPOSIT", depositScope: "ALL_SERVICES", depositPercentage: 30,
      openingHours: { create: week.map((dayOfWeek) => ({ dayOfWeek, isOpen: true, openTime: "07:00", closeTime: "23:00" })) },
      staff: { create: { name: "Zoé", role: "Coiffeuse", color: "#82385a", schedules: { create: week.map((dayOfWeek) => ({ dayOfWeek, plannedStart: "07:00", plannedEnd: "23:00" })) } } },
      serviceCategories: { create: { name: "Coupes" } },
    },
    include: { staff: true, serviceCategories: true },
  });
  ids.venue = venue.id;
  ids.staff = venue.staff[0].id;
  ids.service = (await db.service.create({ data: { venueId: ids.venue, categoryId: venue.serviceCategories[0].id, name: "Couleur", durationMinutes: 30, priceCents: 8000 } })).id;
  ids.plan = (await db.subscriptionPlan.create({ data: { slug, name: "Essai", monthlyPriceCents: 3900, annualPriceCents: 3250, isPublic: false } })).id;
});
afterEach(() => {
  process.env.PAYMENT_MODE = "TEST";
});
afterAll(async () => {
  delete process.env.PAYMENT_MODE;
  if (!ids.venue) return; // sans identifiant, le filtre viserait tous les salons
  await db.booking.deleteMany({ where: { venueId: ids.venue } });
  await db.venue.deleteMany({ where: { id: ids.venue } });
  if (ids.plan) await db.subscriptionPlan.delete({ where: { id: ids.plan } });
  await db.user.deleteMany({ where: { id: ids.owner } });
});

describe("Paiement en ligne d'un rendez-vous", () => {
  it("garde le créneau, survit à une carte refusée, puis confirme", async () => {
    const b = await book();
    expect(b.status).toBe(201);
    expect(await byId(b.id)).toMatchObject({ status: "PENDING_PAYMENT", depositCents: 2400, remainingCents: 5600 });
    expect((await book(b.start)).status).toBe(400);

    const refused = await pay(request({ outcome: "refused" }), ctx(b.token));
    expect(refused.status).toBe(402);
    expect((await refused.json()).error).toContain("Rien n'a été débité");
    expect((await byId(b.id)).status).toBe("PENDING_PAYMENT");

    expect((await pay(request({ outcome: "accepted" }), ctx(b.token))).status).toBe(200);
    expect(await byId(b.id)).toMatchObject({ status: "CONFIRMED", paymentStatus: "SUCCEEDED" });
    const { payment } = await (await readPayment(new Request("http://localhost"), ctx(b.token))).json();
    expect(payment).toMatchObject({ state: "paid", isTest: true, onlineCents: 2400, remainingCents: 5600 });
  });

  it("montre au salon et au client un paiement attendu, puis libère le créneau", async () => {
    const b = await book();
    const mine = async () => (await getProAppointments({ venueId: ids.venue })).find((a) => a.id === b.id);
    const upcoming = async () => (await getCustomerBookings({ id: ids.owner, email, role: "CLIENT" } as never)).upcoming.find((x) => x.id === b.id);
    expect((await mine())?.awaitingPayment).toBe(true);
    expect((await upcoming())?.payment?.url).toBe(`/pay/${b.token}`);

    await lateBy(b.id, 6);
    expect(await mine()).toBeUndefined();
    expect((await pay(request({ outcome: "accepted" }), ctx(b.token))).status).toBe(409);
    expect((await book(b.start)).status).toBe(201); // la place est déjà reprise
    await releaseUnpaidBookings();
    expect(await byId(b.id)).toMatchObject({ status: "CANCELLED", paymentStatus: "FAILED" });
    expect(await upcoming()).toBeUndefined();
  });

  it("laisse le client renoncer, une seule fois", async () => {
    const b = await book();
    expect((await abandon(new Request("http://localhost"), ctx(b.token))).status).toBe(200);
    expect((await abandon(new Request("http://localhost"), ctx(b.token))).status).toBe(409);
    expect((await book(b.start)).status).toBe(201);
  });

  it("ne confirme pas un paiement arrivé trop tard, et ne compte pas deux fois le même", async () => {
    const late = await book();
    await lateBy(late.id, 10);
    await paymentReceived(late.id, "pi_mock_tard");
    expect(await byId(late.id)).toMatchObject({ status: "CANCELLED", stripePaymentIntentId: null });

    const ok = await book();
    await paymentReceived(ok.id, "pi_mock_un");
    await paymentReceived(ok.id, "pi_mock_un");
    await paymentReceived(ok.id, "pi_mock_deux"); // second onglet : rendu
    expect(await byId(ok.id)).toMatchObject({ status: "CONFIRMED", paymentStatus: "SUCCEEDED", stripePaymentIntentId: "pi_mock_un" });
  });

  it("rembourse quand le salon annule, et quand le client annule à temps", async () => {
    const byVenue = await book();
    await pay(request({ outcome: "accepted" }), ctx(byVenue.token));
    await updateProAppointment(byVenue.id, { venueId: ids.venue, status: "cancelled" });
    expect(await byId(byVenue.id)).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED" });

    const byClient = await book();
    await pay(request({ outcome: "accepted" }), ctx(byClient.token));
    const result = await cancelBookingByCustomer(byClient.id, { id: "x", email, role: "CLIENT" } as never);
    expect(result).toMatchObject({ isRefunded: true, refundAmountEuros: 24 });
  });

  it("garde l'acompte si le client annule trop tard", async () => {
    const b = await book();
    await pay(request({ outcome: "accepted" }), ctx(b.token));
    await db.bookingItem.updateMany({ where: { bookingId: b.id }, data: { startTime: new Date(Date.now() + 2 * 3_600_000), endTime: new Date(Date.now() + 3 * 3_600_000) } });
    const result = await cancelBookingByCustomer(b.id, { id: "x", email, role: "CLIENT" } as never);
    expect(result.isRefunded).toBe(false);
    expect(result.message).toContain("le salon garde");
    expect(await byId(b.id)).toMatchObject({ status: "CANCELLED", paymentStatus: "SUCCEEDED" });
  });

  it("ne demande rien en réel tant que le salon ne peut pas être versé, ni sans clés", async () => {
    const venue = { onlinePaymentMode: "FULL", depositScope: "ALL_SERVICES", depositPercentage: 30, stripeAccountId: "acct_mock_1", stripeChargesEnabled: true, activity: null } as const;
    expect(venuePaymentPolicy(venue, "LIVE").mode).toBe("NONE");
    expect(venuePaymentPolicy({ ...venue, stripeAccountId: "acct_1" }, "LIVE").mode).toBe("FULL");
    process.env.PAYMENT_MODE = "LIVE";
    expect((await book()).data.isConfirmed).toBe(true);
  });
});

describe("Abonnement simulé", () => {
  const sub = () => db.venueSubscription.findUniqueOrThrow({ where: { venueId: ids.venue } });
  const checkout = (outcome: "accepted" | "refused") =>
    createSubscriptionCheckout({ venueId: ids.venue, planId: ids.plan, interval: "MONTHLY", customerEmail: email, outcome });

  it("garde la fin de l'essai, puis renouvelle, échoue, reprend et s'arrête", async () => {
    const trialEndsAt = new Date(Date.now() + 5 * 86_400_000);
    await db.venueSubscription.create({ data: { venueId: ids.venue, planId: ids.plan, status: "TRIALING", trialEndsAt } });
    await expect(checkout("refused")).rejects.toThrow("refusé");
    expect((await sub()).stripeSubscriptionId).toBeNull();
    await checkout("accepted");
    expect(await sub()).toMatchObject({ status: "TRIALING", currentPeriodEnd: trialEndsAt });

    await advanceSimulatedSubscriptions(new Date(trialEndsAt.getTime() + 1000));
    expect((await sub()).status).toBe("ACTIVE");
    await simulateRenewalPayment(ids.venue, "refused");
    expect((await sub()).status).toBe("PAST_DUE");
    await simulateRenewalPayment(ids.venue, "accepted");
    await setSubscriptionRenewal(ids.venue, false);
    expect(await sub()).toMatchObject({ status: "ACTIVE", cancelAtPeriodEnd: true });
    await advanceSimulatedSubscriptions(new Date(Date.now() + 40 * 86_400_000));
    expect((await sub()).status).toBe("CANCELED");
  });
});
