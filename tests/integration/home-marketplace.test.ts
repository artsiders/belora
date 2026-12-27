import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as productsRoute } from "@/app/api/shop/products/route";
import { db } from "@/lib/db";
import { getHomeData, getNavigation } from "@/modules/home/home.service";
import { HOME_SECTION_IDS, homeSettingsSchema, readHomeSettings } from "@/modules/home/settings";
import type { MarketplacePage } from "@/modules/shop/marketplace.service";

const STAMP = Date.now();
const CITY = `Testville${STAMP}`;
const slug = `accueil-test-${STAMP}`;
let ownerId: string;
let venueId: string;
let activityId: string;

const search = async (params: Record<string, string>) => {
  const res = await productsRoute(new Request(`http://localhost/api/shop/products?${new URLSearchParams(params)}`));
  expect(res.status).toBe(200);
  return (await res.json()) as MarketplacePage;
};
const names = async (params: Record<string, string> = {}) => (await search({ city: CITY, sort: "price-asc", ...params })).products.map((p) => p.name);

beforeAll(async () => {
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  activityId = (await db.activity.create({ data: { slug, name: `Accueil test ${STAMP}` } })).id;
  venueId = (
    await db.venue.create({
      data: {
        slug, name: "Salon Accueil", address: "1 rue du Test", postalCode: "75001", city: CITY, latitude: 0, longitude: 0, ownerId, activityId, shopSettings: { enabled: true, safetyStock: 2 },
        products: {
          create: [
            { name: "Huile test", category: "Soins", priceCents: 1000, stock: 10, isOnline: true },
            { name: "Savon test", category: "Corps", priceCents: 3000, stock: null, isOnline: true },
            { name: "Stock réservé", priceCents: 1500, stock: 2, isOnline: true },
            { name: "Caisse seulement", priceCents: 1500, stock: 10 },
            { name: "Refusé", priceCents: 1500, stock: 10, isOnline: true, moderationStatus: "REJECTED" },
          ],
        },
      },
    })
  ).id;
});

afterAll(async () => {
  await db.venue.deleteMany({ where: { id: venueId } });
  await db.activity.deleteMany({ where: { id: activityId } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Page Produits", () => {
  it("ne montre que les produits en ligne, acceptés et réellement disponibles", async () => {
    expect(await names()).toEqual(["Huile test", "Savon test"]);
  });

  it("filtre par texte, rayon et prix", async () => {
    expect(await names({ q: "savon accueil" })).toEqual(["Savon test"]);
    expect(await names({ category: "soins" })).toEqual(["Huile test"]);
    expect(await names({ min: "15" })).toEqual(["Savon test"]);
    expect(await names({ max: "15" })).toEqual(["Huile test"]);
  });

  it("ignore un filtre invalide et une page trop lointaine", async () => {
    const data = await search({ city: CITY, min: "abc", page: "999", sort: "nimporte" });
    expect(data.total).toBe(2);
    expect(data.page).toBe(1);
  });

  it("retire la boutique suspendue, fermée ou dont le métier n'a pas droit à la vente", async () => {
    await db.venue.update({ where: { id: venueId }, data: { shopBlocked: true } });
    expect(await names()).toEqual([]);
    await db.venue.update({ where: { id: venueId }, data: { shopBlocked: false, status: "SUSPENDED" } });
    expect(await names()).toEqual([]);
    await db.venue.update({ where: { id: venueId }, data: { status: "PUBLISHED" } });
    await db.activity.update({ where: { id: activityId }, data: { shopAllowed: false } });
    expect(await names()).toEqual([]);
    await db.activity.update({ where: { id: activityId }, data: { shopAllowed: true } });
    expect(await names()).toHaveLength(2);
  });
});

describe("Accueil", () => {
  it("compte les vrais salons, par métier et par ville", async () => {
    const data = await getHomeData();
    expect(data.cities).toContainEqual({ name: CITY, venueCount: 1 });
    expect(data.activities.find((a) => a.slug === slug)?.venueCount).toBe(1);
    expect((await getNavigation()).hasProducts).toBe(true);
  });

  it("n'invente pas de note pour un salon sans avis", async () => {
    const { venues } = await getHomeData();
    for (const v of venues) expect(v.rating === null).toBe(v.reviewCount === 0);
  });

  it("ne montre que de vraies personnes et de vraies photos, une par salon", async () => {
    const data = await getHomeData();
    expect(data.totals.venues).toBe(data.cities.reduce((acc, c) => acc + c.venueCount, 0));
    expect(data.team.every((m) => m.image && !m.image.includes("avatar-default"))).toBe(true);
    expect(new Set(data.team.map((m) => m.venueSlug)).size).toBe(data.team.length);
    expect(new Set(data.gallery.map((g) => g.slug)).size).toBe(data.gallery.length);
    if (data.featured) expect(data.featured.rating).not.toBeNull();
  });

  it("garde toutes les sections, dans l'ordre choisi, même avec des réglages incomplets", () => {
    const settings = readHomeSettings({ heroTitle: "", sections: [{ id: "products", enabled: false, title: "Nos produits" }] });
    expect(settings.heroTitle).toBe(homeSettingsSchema.parse({}).heroTitle);
    expect(settings.sections[0]).toEqual({ id: "products", enabled: false, title: "Nos produits" });
    expect(settings.sections.map((s) => s.id).sort()).toEqual([...HOME_SECTION_IDS].sort());
    expect(readHomeSettings(null).sections.slice(0, 2).map((s) => s.id)).toEqual(["activities", "venues"]);
  });
});
