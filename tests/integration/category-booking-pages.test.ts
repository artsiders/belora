import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getBookingVenue } from "@/modules/venues/booking-page.service";
import { getCategoryPage } from "@/modules/venues/category-page.service";

const slug = `page-metier-${Date.now()}`;
let ownerId: string;
let activityId: string;

const createVenue = (n: number, city: string, prices: number[], status: "PUBLISHED" | "DRAFT" = "PUBLISHED") =>
  db.venue.create({
    data: {
      slug: `${slug}-${n}`, name: `Salon ${n}`, address: "1 rue du Test", postalCode: "75001", city, latitude: 0, longitude: 0, ownerId, activityId, status, cancellationDelayHours: 48,
      serviceCategories: { create: { name: "Soins" } },
    },
    include: { serviceCategories: true },
  }).then(async (v) => {
    for (const [i, priceCents] of prices.entries())
      await db.service.create({ data: { venueId: v.id, categoryId: v.serviceCategories[0].id, name: i === 0 ? "Soin signature" : `Soin ${n}-${i}`, durationMinutes: 30, priceCents } });
    return v;
  });

beforeAll(async () => {
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  activityId = (await db.activity.create({ data: { slug, name: "Métier test" } })).id;
});

afterAll(async () => {
  await db.venue.deleteMany({ where: { ownerId } });
  await db.activity.deleteMany({ where: { id: activityId } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Page d'un métier", () => {
  it("n'existe que pour un métier proposé par l'administration", async () => {
    expect(await getCategoryPage("metier-inconnu")).toBeNull();
  });

  it("sans salon, n'invente aucun chiffre", async () => {
    const data = await getCategoryPage(slug);
    expect(data).toMatchObject({ venues: [], cities: [], services: [], stats: { venues: 0, fromCents: null, rating: null, reviews: 0 } });
  });

  it("compte les salons publiés, leurs villes et leurs prestations", async () => {
    await createVenue(1, "Paris", [4550, 9000]);
    await createVenue(2, "Paris", [3000]);
    await createVenue(3, "Lyon", [5000]);
    await createVenue(4, "Nice", [100], "DRAFT");
    const data = (await getCategoryPage(slug))!;
    expect(data.stats).toMatchObject({ venues: 3, cities: 2, services: 2, fromCents: 3000 });
    expect(data.cities.map((c) => [c.name, c.venueCount])).toEqual([["Paris", 2], ["Lyon", 1]]);
    expect(data.services[0]).toEqual({ name: "Soin signature", fromCents: 3000, venueCount: 3 });
  });
});

describe("Page de réservation", () => {
  it("garde les centimes, le délai d'annulation du salon et l'absence d'avis", async () => {
    const venue = (await getBookingVenue(`${slug}-1`))!;
    expect(venue.services.map((s) => s.priceCents).sort((a, b) => a - b)).toEqual([4550, 9000]);
    expect(venue).toMatchObject({ cancellationDelayHours: 48, rating: null, reviewCount: 0, image: null, staff: [] });
  });

  it("n'ouvre ni un salon non publié, ni un salon inventé", async () => {
    expect(await getBookingVenue(`${slug}-4`)).toBeNull();
    expect(await getBookingVenue("maison-albar-soins")).toBeNull();
  });
});
