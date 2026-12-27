import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as createBookingRoute } from "@/app/api/bookings/route";
import { db } from "@/lib/db";
import { cancelBookingByCustomer } from "@/modules/account/account.service";
import { clearUnpaidDeposits } from "@/modules/billing/bootstrap";
import { createSaleTicketTransaction } from "@/modules/pro/checkout.service";

const slug = `acompte-${Date.now()}`;
let ownerId: string;
let venueId: string;
let serviceId: string;
let staffId: string;

const week = [0, 1, 2, 3, 4, 5, 6];

const inDays = (days: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
};

/** Rendez-vous d'avant la correction : acompte noté, jamais payé. */
const oldBooking = (hour: number, stripePaymentIntentId: string) =>
  db.booking.create({
    data: {
      reference: `#${slug}-${hour}`, venueId, clientName: "Ancien Client", clientPhone: "0600000000", clientEmail: `${slug}@yopmail.com`,
      status: "PENDING_PAYMENT", totalPriceCents: 8000, depositCents: 2500, remainingCents: 5500, paymentStatus: "PENDING", stripePaymentIntentId,
      items: { create: { serviceId, staffId, startTime: inDays(5, hour), endTime: inDays(5, hour + 1), priceCents: 8000 } },
    },
  });

beforeAll(async () => {
  delete process.env.ONLINE_PAYMENTS_ENABLED;
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  const venue = await db.venue.create({
    data: {
      slug, name: "Salon Acompte", address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 0, longitude: 0, ownerId,
      onlinePaymentMode: "DEPOSIT", depositScope: "ALL_SERVICES", depositPercentage: 30,
      openingHours: { create: week.map((dayOfWeek) => ({ dayOfWeek, isOpen: true, openTime: "08:00", closeTime: "20:00" })) },
      staff: { create: { name: "Zoé", role: "Coiffeuse", color: "#82385a", schedules: { create: week.map((dayOfWeek) => ({ dayOfWeek, plannedStart: "08:00", plannedEnd: "20:00" })) } } },
      serviceCategories: { create: { name: "Coupes" } },
    },
    include: { staff: true, serviceCategories: true },
  });
  venueId = venue.id;
  staffId = venue.staff[0].id;
  serviceId = (await db.service.create({ data: { venueId, categoryId: venue.serviceCategories[0].id, name: "Couleur", durationMinutes: 60, priceCents: 8000, depositRequired: true, depositCents: 2500 } })).id;
});

afterAll(async () => {
  if (!venueId) return; // sans identifiant, le filtre viserait tous les salons
  await db.saleTicket.deleteMany({ where: { venueId } });
  await db.booking.deleteMany({ where: { venueId } });
  await db.venue.deleteMany({ where: { id: venueId } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Acompte demandé, paiement en ligne fermé", () => {
  it("confirme le rendez-vous, avec tout à régler au salon", async () => {
    const res = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        body: JSON.stringify({ venueId, serviceIds: [serviceId], staffId, startTime: inDays(4, 10).toISOString(), clientName: "Léa Test", clientPhone: "0611223344", clientEmail: `lea-${slug}@yopmail.com` }),
      })
    );
    expect(res.status).toBe(201);
    const { booking, isConfirmed, clientSecret } = await res.json();
    expect({ isConfirmed, clientSecret }).toEqual({ isConfirmed: true, clientSecret: null });
    expect(await db.booking.findUnique({ where: { id: booking.id } })).toMatchObject({ status: "CONFIRMED", depositCents: 0, remainingCents: 8000, stripePaymentIntentId: null });
  });

  it("refuse de déduire en caisse un acompte jamais payé, puis encaisse la totalité", async () => {
    const booking = await oldBooking(8, "pi_mock_caisse");
    const ticket = (depositDeducted: number) =>
      createSaleTicketTransaction({
        venueId,
        bookingId: booking.id, clientName: "Ancien Client", paymentMethod: "card", depositDeducted,
        items: [{ title: "Couleur", type: "service", price: 80, quantity: 1, staffId }],
      } as Parameters<typeof createSaleTicketTransaction>[0]);
    await expect(ticket(25)).rejects.toThrow("n'a pas été payé en ligne");
    await ticket(0);
    expect(await db.saleTicket.findFirst({ where: { bookingId: booking.id } })).toMatchObject({ totalTtcCents: 8000, depositDeductedCents: 0 });
    expect(await db.booking.findUnique({ where: { id: booking.id } })).toMatchObject({ status: "COMPLETED", depositCents: 0 });
  });

  it("débloque les anciens rendez-vous, sans toucher à un vrai paiement en cours", async () => {
    const stuck = await oldBooking(12, "pi_mock_ancien");
    const real = await oldBooking(15, "pi_3Reel");
    await clearUnpaidDeposits(db);
    expect(await db.booking.findUnique({ where: { id: stuck.id } })).toMatchObject({ status: "CONFIRMED", depositCents: 0, remainingCents: 8000 });
    expect(await db.booking.findUnique({ where: { id: real.id } })).toMatchObject({ status: "PENDING_PAYMENT", depositCents: 2500 });
  });

  it("n'annonce aucun remboursement quand rien n'a été payé", async () => {
    const booking = await oldBooking(17, "pi_mock_annule");
    const user = await db.user.findUniqueOrThrow({ where: { id: ownerId } });
    const result = await cancelBookingByCustomer(booking.id, user as never);
    expect(result).toMatchObject({ isRefunded: false, refundAmountEuros: 0 });
    expect(result.message).toContain("Rien n'avait été payé en ligne");
  });
});
