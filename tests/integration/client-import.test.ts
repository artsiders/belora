import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", () => ({ auth: async () => (session.userId ? { user: { id: session.userId, role: "PRO" } } : null) }));

import { db } from "@/lib/db";
import { POST as importRoute } from "@/app/api/pro/clients/import/route";
import { POST as checkRoute } from "@/app/api/pro/clients/import/check/route";
import { createBookingTransaction } from "@/modules/booking/booking.service";
import { importClients } from "@/modules/pro/client-import/client-import.service";

/** Import du fichier clients : doublons, accès et reconnaissance des habitués à la réservation. */

const KEY = `import-clients-${Date.now()}`;
const week = [0, 1, 2, 3, 4, 5, 6];
const ids = { owner: "", staffUser: "", venue: "", staff: "", service: "", activity: "" };

const post = (route: typeof importRoute, body: unknown) =>
  route(new Request("http://localhost/api/pro", { method: "POST", headers: { "x-venue-id": ids.venue }, body: JSON.stringify(body) }));
const clients = () => db.customerCRM.findMany({ where: { venueId: ids.venue }, orderBy: { createdAt: "asc" } });
const all = { completeExisting: true, acceptedLines: [] as number[] };

beforeAll(async () => {
  const user = (name: string) =>
    db.user.create({ data: { email: `${KEY}-${name}@yopmail.com`, firstName: name, lastName: "Test", role: "PRO", passwordHash: "x" } }).then((u) => u.id);
  ids.owner = await user("gerant");
  ids.staffUser = await user("equipe");
  const venue = await db.venue.create({
    data: {
      ownerId: ids.owner, name: "Test import", slug: KEY, status: "PUBLISHED", address: "1 rue du Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0,
      openingHours: { create: week.map((dayOfWeek) => ({ dayOfWeek, isOpen: true, openTime: "07:00", closeTime: "23:00" })) },
      staff: { create: { name: "Ana", role: "Coiffeuse", color: "#82385a", userId: ids.staffUser, schedules: { create: week.map((dayOfWeek) => ({ dayOfWeek, plannedStart: "07:00", plannedEnd: "23:00" })) } } },
      serviceCategories: { create: { name: "Coupes" } },
    },
    include: { staff: true, serviceCategories: true },
  });
  ids.venue = venue.id;
  ids.staff = venue.staff[0].id;
  ids.service = (await db.service.create({ data: { venueId: venue.id, categoryId: venue.serviceCategories[0].id, name: "Coupe", durationMinutes: 30, priceCents: 5000 } })).id;
});

beforeEach(async () => {
  if (!ids.venue) throw new Error("Salon de test absent.");
  session.userId = ids.owner;
  await db.booking.deleteMany({ where: { venueId: ids.venue } });
  await db.customerCRM.deleteMany({ where: { venueId: ids.venue } });
});

afterAll(async () => {
  if (ids.venue) {
    await db.booking.deleteMany({ where: { venueId: ids.venue } });
    await db.venue.delete({ where: { id: ids.venue } });
  }
  if (ids.activity) await db.activity.delete({ where: { id: ids.activity } });
  await db.user.deleteMany({ where: { email: { startsWith: KEY } } });
});

describe("Import des clients", () => {
  it("vérifie sans rien enregistrer, puis crée, complète et respecte les choix", async () => {
    await db.customerCRM.create({ data: { venueId: ids.venue, firstName: "Marie", lastName: "Dupont", phone: "0612345678" } });
    const records = [
      { line: 2, firstName: "Marie", lastName: "DUPONT", phone: "+33 6 12 34 56 78", email: "marie@test.fr" },
      { line: 3, firstName: "Léo", lastName: "Dupont", phone: "06 12 34 56 78" },
      { line: 4, firstName: "Tom", lastName: "Dupont", phone: "06 12 34 56 78" },
      { line: 5, firstName: "Zoé", lastName: "Roy", email: "zoe@test.fr", visits: "4", spent: "210,50", lastVisit: "03/11/2026" },
      { line: 6, lastName: "Sans contact" },
    ];
    const checked = await (await post(checkRoute, { records })).json();
    expect(checked.rows.map((r: { status: string }) => r.status)).toEqual(["existing", "conflict", "conflict", "new", "invalid"]);
    expect(await clients()).toHaveLength(1);

    const res = await post(importRoute, { records, completeExisting: true, acceptedLines: [3] });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ created: 2, completed: 1 });
    const saved = await clients();
    expect(saved.map((c) => c.firstName).sort()).toEqual(["Léo", "Marie", "Zoé"]);
    expect(saved.find((c) => c.firstName === "Marie")).toMatchObject({ phone: "0612345678", email: "marie@test.fr" });
    expect(saved.find((c) => c.firstName === "Zoé")).toMatchObject({ phone: "", totalVisits: 4, totalSpentCents: 21050 });

    // Renvoyer le même fichier ne crée rien de plus
    expect(await (await post(importRoute, { records, completeExisting: true, acceptedLines: [3] })).json()).toEqual({ created: 0, completed: 0 });
  });

  it("un double clic ne double pas les fiches", async () => {
    const records = Array.from({ length: 20 }, (_, i) => ({ line: i + 2, fullName: `Client N${i}`, phone: `06110000${10 + i}` }));
    const results = await Promise.all([1, 2, 3].map(() => importClients(ids.venue, { records, ...all })));
    expect(results.map((r) => r.created).sort((a, b) => a - b)).toEqual([0, 0, 20]);
    expect(await clients()).toHaveLength(20);
  });

  it("un client importé qui réserve est un habitué, même si son numéro s'écrit autrement", async () => {
    await importClients(ids.venue, { records: [{ line: 2, fullName: "Nina Roy", phone: "611220001" }], ...all });
    const start = new Date(Date.now() + 5 * 86_400_000);
    start.setUTCHours(10, 0, 0, 0);
    const book = (phone: string, email: string, hour: number) => {
      const startTime = new Date(start);
      startTime.setUTCHours(hour);
      return createBookingTransaction({ venueId: ids.venue, serviceIds: [ids.service], staffId: ids.staff, startTime: startTime.toISOString(), customer: { name: "Nina Roy", phone, email } });
    };
    await book("+33611220001", "nina@test.fr", 10);
    await book("0799000000", "inconnue@test.fr", 12);
    const bookings = await db.booking.findMany({ where: { venueId: ids.venue }, orderBy: { createdAt: "asc" }, select: { isNewClient: true } });
    expect(bookings).toEqual([{ isNewClient: false }, { isNewClient: true }]);
  });

  it("demande l'accès au fichier clients et refuse un fichier vide ou trop long", async () => {
    expect((await post(checkRoute, { records: [] })).status).toBe(400);
    const tooLong = Array.from({ length: 5001 }, (_, i) => ({ line: i + 1, fullName: "A B", phone: "0611111111" }));
    expect((await post(checkRoute, { records: tooLong })).status).toBe(400);
    session.userId = ids.staffUser;
    const body = { records: [{ line: 2, fullName: "A B", phone: "0611111111" }], ...all };
    for (const route of [checkRoute, importRoute]) expect((await post(route, body)).status).toBe(403);
    await db.staffMember.update({ where: { id: ids.staff }, data: { permissions: ["CLIENTS"] } });
    expect((await post(importRoute, body)).status).toBe(201);
  });

  it("un cabinet de santé ne garde que l'identité et les coordonnées", async () => {
    ids.activity = (await db.activity.create({ data: { name: KEY, slug: KEY, isHealth: true } })).id;
    await db.venue.update({ where: { id: ids.venue }, data: { activityId: ids.activity } });
    await importClients(ids.venue, { records: [{ line: 2, fullName: "Luc Bo", phone: "0611111111", notes: "Diabète", visits: "3", spent: "90", lastVisit: "01/12/2026" }], ...all });
    expect((await clients())[0]).toMatchObject({ firstName: "Luc", notes: null, totalVisits: 0, totalSpentCents: 0, lastVisitAt: null });
  });
});
