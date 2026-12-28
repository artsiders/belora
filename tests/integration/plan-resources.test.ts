import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createSubscriptionCheckout } from "@/modules/billing/subscription.service";
import { createResource, removeResource } from "@/modules/pro/resources.service";

/** Limite de cabines et postes du forfait. */

const KEY = `limite-cabines-${Date.now()}`;
let venueId = "";
let ownerId = "";
let small = "";
let big = "";

const add = (name: string) => createResource(venueId, { name, type: "Cabine" });
const active = () => db.resource.count({ where: { venueId, isActive: true } });
const choose = (planId: string) =>
  createSubscriptionCheckout({ venueId, planId, interval: "MONTHLY", customerEmail: `${KEY}@yopmail.com`, outcome: "accepted" });

beforeAll(async () => {
  vi.stubEnv("PAYMENT_MODE", "TEST");
  const owner = await db.user.create({ data: { email: `${KEY}@yopmail.com`, firstName: "A", lastName: "B", role: "PRO" } });
  ownerId = owner.id;
  venueId = (await db.venue.create({
    data: { ownerId, name: "Test cabines", slug: KEY, address: "1 rue du Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0 },
  })).id;
  const plan = async (suffix: string, maxResources: number) =>
    (await db.subscriptionPlan.create({
      data: { slug: `${KEY}-${suffix}`, name: `Test ${suffix}`, monthlyPriceCents: 1000, annualPriceCents: 1000, maxResources, features: [], isPublic: false },
    })).id;
  small = await plan("petit", 2);
  big = await plan("grand", 5);
});

beforeEach(async () => {
  if (!venueId) throw new Error("Salon de test absent.");
  await db.resource.deleteMany({ where: { venueId } });
  await db.venueSubscription.deleteMany({ where: { venueId } });
  await db.venueSubscription.create({ data: { venueId, planId: small, interval: "MONTHLY", status: "ACTIVE" } });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (venueId) await db.venue.delete({ where: { id: venueId } });
  await db.subscriptionPlan.deleteMany({ where: { id: { in: [small, big].filter(Boolean) } } });
  if (ownerId) await db.user.delete({ where: { id: ownerId } });
});

describe("Limite de cabines et postes", () => {
  it("refuse au-delà de la limite, et libère une place après un retrait", async () => {
    const first = await add("Cabine 1");
    await add("Cabine 2");
    await expect(add("Cabine 3")).rejects.toMatchObject({ status: 403, message: expect.stringContaining("jusqu'à 2") });
    await removeResource(venueId, first.id);
    await add("Cabine 3");
    expect(await active()).toBe(2);
  });

  it("tient même avec des ajouts simultanés", async () => {
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => add(`Cabine ${n}`)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await active()).toBe(2);
  });

  it("refuse un forfait trop petit, mais pas de repayer le sien", async () => {
    await choose(big);
    for (const n of [1, 2, 3]) await add(`Cabine ${n}`);
    await expect(choose(small)).rejects.toThrow(/Retirez d'abord 1 cabine ou poste/);
    expect((await db.venueSubscription.findUniqueOrThrow({ where: { venueId } })).planId).toBe(big);
    // Limite abaissée ensuite par l'administration : le salon garde ses cabines et peut toujours payer
    await db.subscriptionPlan.update({ where: { id: big }, data: { maxResources: 1 } });
    await expect(choose(big)).resolves.toMatchObject({ updated: true });
    await expect(add("Cabine 4")).rejects.toMatchObject({ status: 403 });
    await db.subscriptionPlan.update({ where: { id: big }, data: { maxResources: 5 } });
  });

  it("bloque l'ajout, pas le retrait, quand l'abonnement est arrêté", async () => {
    const cabin = await add("Cabine 1");
    await db.venueSubscription.update({ where: { venueId }, data: { status: "CANCELED" } });
    await expect(add("Cabine 2")).rejects.toThrow(/n'est plus actif/);
    await removeResource(venueId, cabin.id);
    expect(await active()).toBe(0);
  });
});
