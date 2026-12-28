import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffPermission } from "@prisma/client";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", () => ({ auth: async () => (session.userId ? { user: { id: session.userId, role: "PRO" } } : null) }));

import { db } from "@/lib/db";
import { GET as listAppointments, POST as createAppointment } from "@/app/api/pro/appointments/route";
import { GET as readAppointment, PATCH as patchAppointment } from "@/app/api/pro/appointments/[id]/route";
import { GET as dailySummary } from "@/app/api/pro/checkout/daily-summary/route";
import { GET as listClients } from "@/app/api/pro/clients/route";
import { GET as readNotifications } from "@/app/api/pro/notifications/route";
import { GET as listStaff } from "@/app/api/pro/staff/route";
import { POST as clockIn } from "@/app/api/pro/staff/clock-in/route";
import { GET as readStats } from "@/app/api/pro/stats/route";
import { GET as readSubscription } from "@/app/api/pro/subscription/route";
import { PUT as putAccess } from "@/app/api/pro/settings/team/[staffId]/access/route";
import { GET as listVenues } from "@/app/api/pro/venues/route";
import { describePasswordToken, resetPasswordWithToken } from "@/modules/auth/auth.service";
import * as authService from "@/modules/auth/auth.service";
import { createManualProAppointment } from "@/modules/pro/pro-agenda.service";
import { createProService, createStaffMember, getTeamSettings } from "@/modules/pro/settings.service";

/** Ce qu'un collaborateur connecté peut voir et faire, selon ce que le gérant lui a ouvert. */

const KEY = `acces-equipe-${Date.now()}`;
const date = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const mail = (name: string) => `${KEY}-${name}@yopmail.com`;
let venueId = "";
let ownerId = "";
let anaUser = "";
let ana = "";
let ben = "";
let serviceId = "";
let anaApt = "";
let benApt = "";

const req = (method = "GET", body?: unknown) =>
  new Request("http://localhost/api/pro", { method, headers: { "x-venue-id": venueId }, body: body ? JSON.stringify(body) : undefined });
const at = <K extends string>(key: K, value: string) => ({ params: Promise.resolve({ [key]: value } as Record<K, string>) });
const grant = (...permissions: StaffPermission[]) => db.staffMember.update({ where: { id: ana }, data: { permissions } });
const book = (staffId: string, startTime: string) =>
  createManualProAppointment({ venueId, serviceId, staffId, date, startTime, clientName: `Client ${startTime}`, clientPhone: "0611111111" }).then((a) => a.id);

beforeAll(async () => {
  const user = (name: string) =>
    db.user.create({ data: { email: mail(name), firstName: name, lastName: "Test", role: "PRO", passwordHash: "x" } }).then((u) => u.id);
  ownerId = await user("gerant");
  anaUser = await user("ana");
  venueId = (await db.venue.create({
    data: { ownerId, name: "Test accès", slug: KEY, status: "PUBLISHED", address: "1 rue du Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0 },
  })).id;
  const categoryId = (await db.serviceCategory.create({ data: { venueId, name: "Tout", order: 1 } })).id;
  ana = (await createStaffMember(venueId, { name: "Ana Test", role: "Coiffeuse", color: "#82385a" })).id;
  ben = (await createStaffMember(venueId, { name: "Ben Durand", role: "Coiffeur", color: "#82385a" })).id;
  await db.staffMember.update({ where: { id: ana }, data: { userId: anaUser } });
  serviceId = (await createProService(venueId, { name: "Coupe", categoryId, durationMinutes: 30, priceEuros: 20 })).id;
  anaApt = await book(ana, "10:00");
  benApt = await book(ben, "11:00");
  // Prise en ligne : elle doit apparaître dans la cloche de la bonne personne
  await db.booking.updateMany({ where: { venueId }, data: { channel: "MARKETPLACE" } });
});

beforeEach(async () => {
  if (!venueId) throw new Error("Salon de test absent.");
  session.userId = anaUser;
  await grant();
});

afterAll(async () => {
  if (venueId) {
    await db.booking.deleteMany({ where: { venueId } });
    await db.venue.delete({ where: { id: venueId } });
  }
  await db.user.deleteMany({ where: { email: { startsWith: KEY } } });
});

describe("Accès d'un collaborateur", () => {
  it("sans rien d'ouvert, ne voit que son agenda et son pointage", async () => {
    const { appointments } = await (await listAppointments(req())).json();
    expect(appointments.map((a: { id: string }) => a.id)).toEqual([anaApt]);
    expect((await (await listStaff(req())).json()).staff.map((s: { id: string }) => s.id)).toEqual([ana]);
    for (const route of [dailySummary, listClients, readSubscription, readStats]) expect((await route(req())).status).toBe(403);
    expect((await clockIn(req("POST", { staffId: ana }))).status).toBe(200);
    expect((await clockIn(req("POST", { staffId: ben }))).status).toBe(403);
    const { items } = await (await readNotifications(req())).json();
    expect(items.map((i: { clientName: string }) => i.clientName)).toEqual(["Client 10:00"]);
  });

  it("ne touche pas aux rendez-vous des autres", async () => {
    expect((await readAppointment(req(), at("id", benApt))).status).toBe(404);
    expect((await patchAppointment(req("PATCH", { status: "cancelled" }), at("id", benApt))).status).toBe(404);
    expect((await patchAppointment(req("PATCH", { staffId: ben }), at("id", anaApt))).status).toBe(403);
    const body = { serviceId, staffId: ben, date, startTime: "15:00", clientName: "Client Test", clientPhone: "0611111111" };
    expect((await createAppointment(req("POST", body))).status).toBe(403);
    expect((await db.booking.findUniqueOrThrow({ where: { id: benApt } })).status).not.toBe("CANCELLED");
  });

  it("applique tout de suite ce que le gérant ouvre, et rien de plus", async () => {
    await grant("TEAM_AGENDA", "CHECKOUT");
    expect((await (await listAppointments(req())).json()).appointments).toHaveLength(2);
    expect((await dailySummary(req())).status).toBe(200);
    expect((await listClients(req())).status).toBe(403);
    expect((await readSubscription(req())).status).toBe(403);
    const { venues } = await (await listVenues()).json();
    expect(venues[0].access).toEqual({ isManager: false, permissions: ["TEAM_AGENDA", "CHECKOUT"], staffId: ana });
  });

  it("laisse tout au gérant, qui est seul à choisir les accès", async () => {
    const body = { permissions: ["SETTINGS", "TEAM_HOURS"] };
    await grant("SETTINGS", "TEAM_HOURS");
    expect((await putAccess(req("PUT", { permissions: ["CLIENTS"] }), at("staffId", ana))).status).toBe(403);
    session.userId = ownerId;
    for (const route of [dailySummary, listClients, readSubscription, readStats]) expect((await route(req())).status).toBe(200);
    expect((await putAccess(req("PUT", body), at("staffId", ana))).status).toBe(200);
    expect((await putAccess(req("PUT", { permissions: ["TOUT"] }), at("staffId", ana))).status).toBe(400);
  });
});

describe("Invitation d'un collaborateur", () => {
  const invite = (body: object) => putAccess(req("PUT", { permissions: ["CLIENTS"], ...body }), at("staffId", ben));
  const account = async () => (await getTeamSettings(venueId)).find((s) => s.id === ben)!;

  it("refuse une adresse déjà utilisée, sans rien enregistrer", async () => {
    session.userId = ownerId;
    const res = await invite({ email: mail("ana") });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/déjà un compte/);
    expect(await account()).toMatchObject({ account: "NONE", permissions: [] });
  });

  it("invite, corrige l'adresse, puis ouvre le compte avec ses accès", async () => {
    session.userId = ownerId;
    const sent = vi.spyOn(authService, "sendProInvitation");
    expect((await invite({ email: mail("faute") })).status).toBe(200);
    expect(await account()).toMatchObject({ account: "PENDING", permissions: ["CLIENTS"] });
    expect((await invite({ email: mail("ben") })).status).toBe(200);
    const [first, second] = await Promise.all(sent.mock.results.map((r) => r.value));
    const token = (r: { invitationUrl: string }) => new URL(r.invitationUrl).searchParams.get("token")!;
    // Le lien parti à la mauvaise adresse ne marche plus
    expect(await describePasswordToken(token(first))).toBeNull();
    expect(await resetPasswordWithToken(token(second), "Essai-2026-ok")).toMatchObject({ email: mail("ben"), role: "PRO" });
    expect(await account()).toMatchObject({ account: "ACTIVE", email: mail("ben") });
    // Compte activé : le gérant ne peut plus en changer l'adresse
    expect((await invite({ email: mail("autre") })).status).toBe(400);

    session.userId = (await db.user.findUniqueOrThrow({ where: { email: mail("ben") } })).id;
    expect((await listClients(req())).status).toBe(200);
    expect((await dailySummary(req())).status).toBe(403);
  });
});
