import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getHomeSettings, updateHomeSettings } from "@/modules/home/home.service";
import type { HomeSettings } from "@/modules/home/settings";
import { getProDemo, getProNetwork, listProDemoVenues } from "@/modules/pro/pro-landing.service";

const slug = `demo-pro-${Date.now()}`;
let saved: HomeSettings;
let ownerId: string;
let venueId: string;

beforeAll(async () => {
  saved = await getHomeSettings();
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  venueId = (
    await db.venue.create({
      data: {
        slug, name: "Salon Démo", address: "1 rue du Test", postalCode: "75001", city: `Démoville${slug}`, latitude: 0, longitude: 0, ownerId,
        staff: { create: { name: "Zoé Test", role: "Coiffeuse", color: "#82385a" } },
      },
    })
  ).id;
  const categoryId = (await db.serviceCategory.create({ data: { venueId, name: "Coupes" } })).id;
  await db.service.createMany({
    data: [
      { venueId, categoryId, name: "Très longue", durationMinutes: 300, priceCents: 9050, order: 0 },
      { venueId, categoryId, name: "Coupe", durationMinutes: 45, priceCents: 4000, order: 1 },
      { venueId, categoryId, name: "Retirée", durationMinutes: 45, priceCents: 1000, order: 2, isActive: false },
    ],
  });
});

afterAll(async () => {
  await updateHomeSettings(saved);
  await db.venue.deleteMany({ where: { id: venueId } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Page pro", () => {
  it("montre l'équipe et les prix du salon choisi, sans chevauchement", async () => {
    await updateHomeSettings({ ...saved, proDemo: slug });
    const demo = await getProDemo();
    expect(demo?.venue.slug).toBe(slug);
    expect(demo?.staff).toHaveLength(1);
    expect(demo?.staff[0].appointments.map((a) => [a.service, a.start, a.end, a.priceCents])).toEqual([
      ["Très longue", "10h00", "15h00", 9050],
      ["Coupe", "15h00", "15h45", 4000],
    ]);
  });

  it("masque l'exemple sur demande, ou si le salon n'est plus en ligne", async () => {
    await db.venue.update({ where: { id: venueId }, data: { status: "SUSPENDED" } });
    expect(await getProDemo()).toBeNull();
    expect((await listProDemoVenues()).some((v) => v.slug === slug)).toBe(false);
    await db.venue.update({ where: { id: venueId }, data: { status: "PUBLISHED" } });
    await updateHomeSettings({ ...saved, proDemo: "none" });
    expect(await getProDemo()).toBeNull();
  });

  it("compte les salons en ligne", async () => {
    const before = await getProNetwork();
    await db.venue.update({ where: { id: venueId }, data: { status: "SUSPENDED" } });
    expect(await getProNetwork()).toEqual({ venues: before.venues - 1, cities: before.cities - 1 });
  });
});
