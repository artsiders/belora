import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BookingStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getDailySummary } from "@/modules/pro/checkout.service";
import { getVenueStats } from "@/modules/stats/stats.service";

/** Mercredi 17 juin 2026, 14 h à Paris. Chiffres attendus calculés à la main. */
const NOW = new Date("2026-06-17T12:00:00Z");
const KEY = `stats-${Date.now()}`;
let venueId = "";
let ownerId = "";
let staffId = "";
let formerId = "";
let serviceId = "";
let n = 0;

const stats = (month?: string) => getVenueStats(venueId, month, NOW);

function ticket(createdAt: string, totalTtcCents: number, lines: { type: "SERVICE" | "PRODUCT"; label: string; quantity: number; totalTtcCents: number }[] = [], depositDeductedCents = 0) {
  return db.saleTicket.create({
    data: {
      venueId, ticketNumber: `${KEY}-${++n}`, clientName: "Test", createdAt: new Date(createdAt), totalTtcCents, depositDeductedCents,
      subtotalHtCents: totalTtcCents, vatAmountCents: 0, paymentMethod: "CASH", cashAmountCents: totalTtcCents,
      lines: { create: lines.map((l) => ({ ...l, unitPriceCents: l.totalTtcCents / l.quantity, vatRateBps: 2000 })) },
    },
  });
}

function visit(startTime: string, minutes: number, customerId: string | null, status: BookingStatus = "COMPLETED", staff = staffId, phone = "0600000000") {
  const start = new Date(startTime);
  return db.booking.create({
    data: {
      venueId, reference: `${KEY}-${++n}`, clientName: "Test", clientPhone: phone, customerId, status, totalPriceCents: 1000,
      items: { create: { serviceId, staffId: staff, startTime: start, endTime: new Date(start.getTime() + minutes * 60_000), priceCents: 1000 } },
    },
  });
}

beforeAll(async () => {
  const createdAt = new Date("2026-05-01T08:00:00Z");
  ownerId = (await db.user.create({ data: { email: `${KEY}@yopmail.com`, firstName: "Stats", lastName: "Test", role: "PRO" } })).id;
  venueId = (await db.venue.create({
    data: {
      ownerId, createdAt, name: "Test stats", slug: KEY, address: "1 rue du Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0,
      // Ouvert le mercredi seulement, de 9 h à 19 h, pause de 12 h à 13 h
      openingHours: { create: { dayOfWeek: 3, openTime: "09:00", closeTime: "19:00", breakStart: "12:00", breakEnd: "13:00" } },
      closures: { create: { startDate: new Date("2026-06-03"), endDate: new Date("2026-06-03") } },
    },
  })).id;
  const categoryId = (await db.serviceCategory.create({ data: { venueId, name: "Tout", order: 1 } })).id;
  serviceId = (await db.service.create({ data: { venueId, categoryId, name: "Coupe", durationMinutes: 60, priceCents: 1000 } })).id;
  const member = (name: string, isActive: boolean) =>
    db.staffMember.create({
      data: { venueId, name, isActive, createdAt, role: "Coiffeur", color: "#82385a", schedules: { create: { dayOfWeek: 3, plannedStart: "09:00", plannedEnd: "18:00" } } },
    }).then((s) => s.id);
  staffId = await member("Ana", true);
  formerId = await member("Ben", false);
  const customer = (firstName: string, totalVisits: number) =>
    db.customerCRM.create({ data: { venueId, firstName, lastName: "Test", phone: "0600000000", totalVisits } }).then((c) => c.id);
  const [regular, fresh, offline] = await Promise.all([customer("Habituée", 0), customer("Nouvelle", 1), customer("Ancienne fiche", 5)]);

  await ticket("2026-05-31T21:30:00Z", 4000); // 31 mai, 23 h 30 à Paris
  await ticket("2026-05-10T10:00:00Z", 6000);
  await ticket("2026-05-31T22:30:00Z", 1000, [{ type: "SERVICE", label: "Barbe", quantity: 1, totalTtcCents: 1000 }]); // 1er juin à Paris
  await ticket("2026-06-10T10:00:00Z", 8000, [
    { type: "SERVICE", label: "Coupe", quantity: 2, totalTtcCents: 7000 },
    { type: "PRODUCT", label: "Huile", quantity: 1, totalTtcCents: 3000 },
  ], 2000);

  await visit("2026-05-13T08:00:00Z", 60, regular);
  await visit("2026-06-10T07:00:00Z", 60, regular);
  await visit("2026-06-10T08:00:00Z", 60, fresh);
  await visit("2026-06-10T11:00:00Z", 60, offline);
  await visit("2026-06-10T13:00:00Z", 60, null, "NO_SHOW");
  await visit("2026-06-10T14:00:00Z", 60, null, "CANCELLED");
  await visit("2026-06-17T15:00:00Z", 60, null, "CONFIRMED"); // plus tard aujourd'hui
  await visit("2026-05-20T08:00:00Z", 60, null, "COMPLETED", formerId, "0611223344");
}, 30_000);

afterAll(async () => {
  if (venueId) {
    await db.booking.deleteMany({ where: { venueId } });
    await db.venue.delete({ where: { id: venueId } });
  }
  if (ownerId) await db.user.delete({ where: { id: ownerId } });
});

describe("Statistiques d'un salon", () => {
  it("additionne les tickets du mois, jour par jour, à l'heure du salon", async () => {
    const { revenue, month, isCurrentMonth, firstMonth } = await stats();
    expect({ month, isCurrentMonth, firstMonth }).toEqual({ month: "2026-06", isCurrentMonth: true, firstMonth: "2026-05" });
    expect(revenue).toMatchObject({ totalCents: 9000, ticketCount: 2, depositsCents: 2000, previousCents: 6000, previousLastDay: 17 });
    expect(revenue.days).toHaveLength(17);
    expect(revenue.days.filter((d) => d.cents > 0)).toEqual([{ date: "2026-06-01", cents: 1000 }, { date: "2026-06-10", cents: 8000 }]);
    // Même montant que la caisse ce jour-là
    expect((await getDailySummary(venueId, "2026-06-10")).totals.totalTtc).toBe(80);
  });

  it("compare un mois terminé au mois précédent entier", async () => {
    const { revenue, isCurrentMonth, team } = await stats("2026-05");
    expect(isCurrentMonth).toBe(false);
    expect(revenue).toMatchObject({ totalCents: 10000, previousCents: null, previousLastDay: 30 });
    expect(revenue.days).toHaveLength(31);
    // Une personne partie reste visible sur les mois où elle a travaillé
    expect(team.map((m) => [m.name, m.isActive, m.appointments, m.fillRate === null])).toEqual([["Ana", true, 1, false], ["Ben", false, 1, true]]);
  });

  it("classe les ventes par montant, prestations et produits à part", async () => {
    const { bestServices, bestProducts } = await stats();
    expect(bestServices).toEqual([{ name: "Coupe", quantity: 2, totalCents: 7000 }, { name: "Barbe", quantity: 1, totalCents: 1000 }]);
    expect(bestProducts).toEqual([{ name: "Huile", quantity: 1, totalCents: 3000 }]);
  });

  it("distingue nouveaux et habituels, sans les absents ni les rendez-vous à venir", async () => {
    expect((await stats()).clients).toEqual({ newCount: 1, returningCount: 2 });
  });

  it("calcule le remplissage sur les heures prévues", async () => {
    // Mercredis 10 et 17 juin (le 3 est fermé) : 2 × 8 h. Pris : 9-11 h, 13-14 h, puis 17-18 h le 17 = 4 h
    expect((await stats()).team).toEqual([{ id: staffId, name: "Ana", isActive: true, appointments: 4, noShows: 1, fillRate: 4 / 16 }]);
  });

  it("ramène un mois à venir au mois en cours", async () => {
    expect((await stats("2027-01")).month).toBe("2026-06");
  });
});
