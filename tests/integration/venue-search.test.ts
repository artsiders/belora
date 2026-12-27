import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as venuesRoute } from "@/app/api/venues/route";
import { db } from "@/lib/db";
import { getHomeData } from "@/modules/home/home.service";
import { getCategoryPage } from "@/modules/venues/category-page.service";
import { getVenuePage } from "@/modules/venues/venue-page.service";
import type { VenueSearchPage } from "@/modules/venues/venue-search.service";

const STAMP = Date.now();
const CITY = `Ficheville${STAMP}`;
const slug = `fiche-test-${STAMP}`;
let ownerId: string;
let venueId: string;
let activityId: string;

const search = async (params: Record<string, string> = {}) => {
  const res = await venuesRoute(new Request(`http://localhost/api/venues?${new URLSearchParams({ location: CITY, ...params })}`));
  expect(res.status).toBe(200);
  return (await res.json()) as VenueSearchPage;
};

beforeAll(async () => {
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  activityId = (await db.activity.create({ data: { slug, name: `Fiche test ${STAMP}`, icon: "brush" } })).id;
  venueId = (
    await db.venue.create({
      data: { slug, name: "Salon Fiche", address: "1 rue du Test", postalCode: "75001", city: CITY, latitude: 0, longitude: 0, ownerId, activityId },
    })
  ).id;
});

afterAll(async () => {
  await db.venue.deleteMany({ where: { id: venueId } });
  await db.activity.deleteMany({ where: { id: activityId } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Recherche de salons", () => {
  it("n'invente ni note, ni prix, ni créneau, ni position", async () => {
    const { venues, pagination } = await search();
    expect(pagination.total).toBe(1);
    expect(venues[0]).toMatchObject({ rating: null, reviewCount: 0, fromCents: null, nextSlot: null, coordinates: null, hasShop: false });
  });

  it("filtre par métier, et ignore une date invalide", async () => {
    expect((await search({ category: slug })).venues).toHaveLength(1);
    expect((await search({ category: "autre-metier" })).venues).toHaveLength(0);
    expect((await search({ date: "demain" })).venues).toHaveLength(1);
  });

  it("avec une date, ne garde que les salons qui ont un créneau ce jour-là", async () => {
    expect((await search({ date: "2030-01-07" })).venues).toHaveLength(0);
  });

  it("ne garde que les salons qui vendent quelque chose", async () => {
    expect((await search({ shop: "1" })).venues).toHaveLength(0);
    await db.venue.update({
      where: { id: venueId },
      data: { shopSettings: { enabled: true }, products: { create: { name: "Baume test", priceCents: 900, stock: null, isOnline: true } } },
    });
    const { venues } = await search({ shop: "1" });
    expect(venues.map((v) => v.hasShop)).toEqual([true]);
  });
});

describe("Filtre des métiers sur l'accueil", () => {
  it("chaque métier affiché a sa page, avec l'icône choisie", async () => {
    const { activities } = await getHomeData();
    expect(activities.find((a) => a.slug === slug)?.icon).toBe("brush");
    const pages = await Promise.all(activities.map((a) => getCategoryPage(a.slug)));
    expect(pages.map((p) => p?.activity.slug)).toEqual(activities.map((a) => a.slug));
  });
});

describe("Fiche salon", () => {
  it("n'affiche que ce qui est renseigné", async () => {
    expect(await getVenuePage(slug)).toMatchObject({ name: "Salon Fiche", rating: null, categories: [], staff: [], reviews: [] });
  });

  it("disparaît quand le salon n'est plus publié", async () => {
    await db.venue.update({ where: { id: venueId }, data: { status: "SUSPENDED" } });
    expect(await getVenuePage(slug)).toBeNull();
    await db.venue.update({ where: { id: venueId }, data: { status: "PUBLISHED" } });
  });
});
