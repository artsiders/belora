import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as searchRoute } from "@/app/api/venues/route";
import { db } from "@/lib/db";
import { activitySchema } from "@/lib/validations/activity.schema";
import {
  createActivity,
  deleteActivity,
  listPublicActivities,
  resolveSelectedActivity,
  serviceVatRate,
  updateActivity,
} from "@/modules/activities/activity.service";
import { resolveCommissionRate } from "@/modules/billing/commission";
import { createSaleTicketTransaction } from "@/modules/pro/checkout.service";
import { getShopContext } from "@/modules/shop/shop.service";

const name = `Métier d'essai ${Date.now()}`;
const input = (patch = {}) =>
  activitySchema.parse({ name, isActive: true, order: 99, vatRateBps: 0, commissionRate: 0, shopAllowed: false, clientNotes: false, requiresApproval: true, ...patch });
let activityId: string;
let activitySlug: string;
let venueId: string;

const searchIds = async (category: string) => {
  const res = await searchRoute(new Request(`http://localhost/api/venues?category=${category}&limit=50`));
  return ((await res.json()).venues as { id: string }[]).map((v) => v.id);
};

beforeAll(async () => {
  const activity = await createActivity(input());
  activityId = activity.id;
  activitySlug = activity.slug;
  const owner = await db.user.findFirstOrThrow({ where: { email: "pro@yopmail.com" } });
  venueId = (
    await db.venue.create({
      data: {
        slug: `metier-test-${Date.now()}`, name: "Métier Test", tagline: "Coiffure et balayage", ownerId: owner.id, status: "PUBLISHED", activityId,
        shopSettings: { enabled: true }, address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 48.85, longitude: 2.35,
      },
    })
  ).id;
});

afterAll(async () => {
  await db.venue.deleteMany({ where: { id: venueId } });
  await db.activity.deleteMany({ where: { id: activityId } });
});

describe("Métiers configurables", () => {
  it("propose les métiers actifs et refuse un nom déjà pris", async () => {
    expect((await listPublicActivities()).some((a) => a.id === activityId)).toBe(true);
    await expect(createActivity(input({ name: name.toUpperCase() }))).rejects.toThrow("existe déjà");
  });

  it("range l'établissement selon son métier, pas selon les mots de son accroche", async () => {
    expect(await searchIds(activitySlug)).toContain(venueId);
    expect(await searchIds("hair")).not.toContain(venueId);
  });

  it("applique la TVA du métier en caisse, puis celle choisie par le salon", async () => {
    const sell = () => createSaleTicketTransaction({ venueId, clientName: "Cliente Test", paymentMethod: "card", items: [{ id: "1", title: "Séance", type: "service", price: 60, quantity: 1, staffId: "" }] } as never);
    const lineRate = async () => (await db.saleTicketLine.findFirstOrThrow({ where: { ticket: { venueId } }, orderBy: { ticket: { createdAt: "desc" } } })).vatRateBps;
    await sell();
    expect(await lineRate()).toBe(0);
    await db.venue.update({ where: { id: venueId }, data: { serviceVatRateBps: 1000 } });
    await sell();
    expect(await lineRate()).toBe(1000);
    expect(serviceVatRate({ serviceVatRateBps: null, activity: null })).toBe(2000);
    await db.saleTicket.deleteMany({ where: { venueId } });
  });

  it("ferme la boutique quand le métier ne l'autorise pas", async () => {
    expect((await getShopContext({ id: venueId }))?.closedReason).toBe("ACTIVITY");
    await updateActivity(activityId, input({ shopAllowed: true }));
    expect((await getShopContext({ id: venueId }))?.closedReason).toBeNull();
  });

  it("commission : taux négocié, puis métier (même à 0), puis forfait", () => {
    const base = { venueRate: null, venueRateUntil: null, planRate: 0.03, platformRate: 0.02 };
    expect(resolveCommissionRate({ ...base, activityRate: 0 })).toBe(0);
    expect(resolveCommissionRate({ ...base, activityRate: null })).toBe(0.03);
    expect(resolveCommissionRate({ ...base, activityRate: 0, venueRate: 0.05 })).toBe(0.05);
  });

  it("refuse de supprimer un métier exercé, et de choisir un métier désactivé", async () => {
    await expect(deleteActivity(activityId)).rejects.toThrow("Désactivez-le");
    await updateActivity(activityId, input({ isActive: false }));
    await expect(resolveSelectedActivity(activityId)).rejects.toThrow("n'est plus proposé");
  });
});
