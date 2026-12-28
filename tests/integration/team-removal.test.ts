import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { refreshSessionToken } from "@/lib/session-token";
import { createSubscriptionCheckout } from "@/modules/billing/subscription.service";
import { createManualProAppointment, getProAppointments, updateProAppointment } from "@/modules/pro/pro-agenda.service";
import { createProService, createStaffMember } from "@/modules/pro/settings.service";
import { listFormerStaff, removeStaffMember, restoreStaffMember } from "@/modules/pro/team.service";
import { getBookingVenue } from "@/modules/venues/booking-page.service";

/** Départ et retour d'un collaborateur, et limite d'équipe du forfait. */

const KEY = `retrait-equipe-${Date.now()}`;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
let venueId = "";
let ownerId = "";
let memberUserId = "";
let categoryId = "";
let ana = "";
let ben = "";
let small = "";
let big = "";

const book = (staffId: string, serviceId: string, date: string) =>
  createManualProAppointment({ venueId, serviceId, staffId, date, startTime: "10:00", clientName: "Client Test", clientPhone: "0611111111" });
const service = (name: string, assignedStaffIds?: string[]) =>
  createProService(venueId, { name, categoryId, durationMinutes: 30, priceEuros: 20, assignedStaffIds }).then((s) => s.id);

beforeAll(async () => {
  vi.stubEnv("PAYMENT_MODE", "TEST");
  const user = (suffix: string) =>
    db.user.create({ data: { email: `${KEY}-${suffix}@yopmail.com`, firstName: "A", lastName: "B", role: "PRO" } }).then((u) => u.id);
  ownerId = await user("gerant");
  memberUserId = await user("ben");
  venueId = (await db.venue.create({
    data: { ownerId, name: "Test équipe", slug: KEY, status: "PUBLISHED", address: "1 rue du Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0 },
  })).id;
  categoryId = (await db.serviceCategory.create({ data: { venueId, name: "Tout", order: 1 } })).id;
  const plan = async (suffix: string, maxStaff: number) =>
    (await db.subscriptionPlan.create({
      data: { slug: `${KEY}-${suffix}`, name: `Test ${suffix}`, monthlyPriceCents: 1000, annualPriceCents: 1000, maxStaff, features: [], isPublic: false },
    })).id;
  small = await plan("solo", 1);
  big = await plan("duo", 2);
});

beforeEach(async () => {
  if (!venueId) throw new Error("Salon de test absent.");
  await db.booking.deleteMany({ where: { venueId } });
  await db.service.deleteMany({ where: { venueId } });
  await db.staffMember.deleteMany({ where: { venueId } });
  await db.venueSubscription.deleteMany({ where: { venueId } });
  await db.venueSubscription.create({ data: { venueId, planId: big, interval: "MONTHLY", status: "ACTIVE" } });
  ana = (await createStaffMember(venueId, { name: "Ana", role: "Coiffeuse", color: "#82385a" })).id;
  ben = (await createStaffMember(venueId, { name: "Ben", role: "Coiffeur", color: "#82385a" })).id;
  await db.staffMember.update({ where: { id: ben }, data: { userId: memberUserId } });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (venueId) {
    await db.booking.deleteMany({ where: { venueId } });
    await db.venue.delete({ where: { id: venueId } });
  }
  await db.subscriptionPlan.deleteMany({ where: { id: { in: [small, big].filter(Boolean) } } });
  await db.user.deleteMany({ where: { id: { in: [ownerId, memberUserId].filter(Boolean) } } });
});

describe("Retrait d'un collaborateur", () => {
  it("n'est plus réservable, mais ses anciens rendez-vous gardent son nom", async () => {
    const cut = await service("Coupe");
    await book(ben, cut, day(-3));
    await removeStaffMember(venueId, ben);
    expect((await getBookingVenue(KEY))?.staff.map((s) => s.id)).toEqual([ana]);
    await expect(book(ben, cut, day(3))).rejects.toThrow();
    const [old] = await getProAppointments({ venueId });
    expect(old.staffName).toBe("Ben");
    // Un ancien rendez-vous ne revient pas dans son agenda
    await expect(updateProAppointment(old.id, { venueId, date: day(3) })).rejects.toThrow(/ne fait plus partie/);
  });

  it("refuse tant qu'il a un rendez-vous à venir, puis accepte une fois annulé", async () => {
    const apt = await book(ben, await service("Coupe"), day(3));
    await expect(removeStaffMember(venueId, ben)).rejects.toThrow(/encore un rendez-vous à venir/);
    await updateProAppointment(apt.id, { venueId, status: "cancelled" });
    await removeStaffMember(venueId, ben);
    expect((await listFormerStaff(venueId)).map((s) => s.name)).toEqual(["Ben"]);
  });

  it("ne laisse pas de rendez-vous à une personne retirée au même instant", async () => {
    const cut = await service("Coupe");
    const [booking, removal] = await Promise.allSettled([book(ben, cut, day(3)), removeStaffMember(venueId, ben)]);
    expect([booking.status, removal.status].filter((s) => s === "fulfilled")).toHaveLength(1);
  });

  it("refuse la seule personne qui réalise une prestation, et la dernière de l'équipe", async () => {
    await service("Chignon", [ben]);
    await expect(removeStaffMember(venueId, ben)).rejects.toThrow(/Chignon/);
    await removeStaffMember(venueId, ana);
    await expect(removeStaffMember(venueId, ben)).rejects.toThrow(/au moins une personne/);
  });

  it("ferme l'accès au salon, même dans une session déjà ouverte, et le rend au retour", async () => {
    const token = { id: memberUserId, role: "PRO", venueId, staffId: ben } as never;
    expect(await refreshSessionToken(token)).toMatchObject({ venueId, staffId: ben });
    await removeStaffMember(venueId, ben);
    expect(await refreshSessionToken(token)).toMatchObject({ venueId: null, staffId: null });
    await restoreStaffMember(venueId, ben);
    expect(await refreshSessionToken({ id: memberUserId, role: "PRO" } as never)).toMatchObject({ venueId, staffId: ben });
  });

  it("respecte le forfait : retour, ajouts simultanés et forfait trop petit", async () => {
    const choose = (planId: string) =>
      createSubscriptionCheckout({ venueId, planId, interval: "MONTHLY", customerEmail: `${KEY}@yopmail.com`, outcome: "accepted" });
    await expect(choose(small)).rejects.toThrow(/Retirez d'abord 1 collaborateur/);
    await removeStaffMember(venueId, ben);
    const add = (name: string) => createStaffMember(venueId, { name, role: "Coiffeur", color: "#82385a" });
    const results = await Promise.allSettled([add("Cléo"), add("Dan"), add("Eli")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(restoreStaffMember(venueId, ben)).rejects.toMatchObject({ status: 403 });
    const added = await db.staffMember.findFirstOrThrow({ where: { venueId, isActive: true, id: { not: ana } } });
    await removeStaffMember(venueId, added.id);
    await expect(choose(small)).resolves.toMatchObject({ updated: true });
  });
});
