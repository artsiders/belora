import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as createBookingRoute } from "@/app/api/bookings/route";
import { db } from "@/lib/db";
import type { ActivityInput } from "@/lib/validations/activity.schema";
import { createReviewForBooking } from "@/modules/account/account.service";
import { createActivity, listPublicActivities, setHealthEnabled, updateActivity } from "@/modules/activities/activity.service";
import { getAdminVenues, updateAdminVenue } from "@/modules/admin/admin.service";
import { EMPTY_HEALTH_DETAILS } from "@/modules/health/health";
import { createClientCRM, updateClientCRM } from "@/modules/pro/clients.service";
import { getProAppointments, updateProAppointment } from "@/modules/pro/pro-agenda.service";
import { getEstablishmentSettings, updateEstablishmentSettings } from "@/modules/pro/settings.service";
import { getBookingVenue } from "@/modules/venues/booking-page.service";
import { getVenuePage } from "@/modules/venues/venue-page.service";
import { searchVenues } from "@/modules/venues/venue-search.service";

const slug = `sante-${Date.now()}`;
const week = [0, 1, 2, 3, 4, 5, 6];
const ids = { owner: "", venue: "", service: "", staff: "", activity: "" };
let wasEnabled = false;
let hour = 7;

const input: ActivityInput = {
  name: `Métier ${slug}`, isActive: true, order: 99, vatRateBps: 0, isHealth: true, icon: "health",
  // Volontairement contraires aux règles de santé
  commissionRate: 0.2, shopAllowed: true, clientNotes: true, requiresApproval: false,
};

async function book(extra: Record<string, unknown> = { visitType: "FIRST" }) {
  const start = new Date();
  start.setDate(start.getDate() + 4);
  start.setUTCHours(++hour, 0, 0, 0);
  const res = await createBookingRoute(
    new Request("http://localhost/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId: ids.venue, serviceIds: [ids.service], staffId: ids.staff, startTime: start.toISOString(), clientName: "Léa Test", clientPhone: "0611223344", clientEmail: `lea-${slug}@yopmail.com`, ...extra }),
    }),
  );
  const data = await res.json();
  return { status: res.status, data, id: data.booking?.id as string };
}

beforeAll(async () => {
  process.env.PAYMENT_MODE = "TEST";
  wasEnabled = (await db.platformSetting.findFirst())?.healthEnabled ?? false;
  await setHealthEnabled(true);
  ids.activity = (await createActivity(input)).id;
  ids.owner = (await db.user.create({ data: { email: `${slug}@yopmail.com`, passwordHash: "x", firstName: "A", lastName: "B", role: "PRO" } })).id;
  const venue = await db.venue.create({
    data: {
      slug, name: `Cabinet ${slug}`, address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 0, longitude: 0, ownerId: ids.owner, activityId: ids.activity,
      // Acompte et taux négocié : ignorés pour un cabinet
      onlinePaymentMode: "DEPOSIT", depositScope: "ALL_SERVICES", depositPercentage: 30, commissionRate: 0.15,
      healthDetails: { ...EMPTY_HEALTH_DETAILS, specialty: "Médecine générale", rpps: "00000000009" },
      openingHours: { create: week.map((dayOfWeek) => ({ dayOfWeek, isOpen: true, openTime: "07:00", closeTime: "23:00" })) },
      staff: { create: { name: "Dr Test", role: "Médecin", color: "#82385a", schedules: { create: week.map((dayOfWeek) => ({ dayOfWeek, plannedStart: "07:00", plannedEnd: "23:00" })) } } },
      serviceCategories: { create: { name: "Consultations" } },
    },
    include: { staff: true, serviceCategories: true },
  });
  ids.venue = venue.id;
  ids.staff = venue.staff[0].id;
  ids.service = (await db.service.create({ data: { venueId: ids.venue, categoryId: venue.serviceCategories[0].id, name: "Consultation", durationMinutes: 30, priceCents: 3000, depositRequired: true, depositCents: 1000 } })).id;
});

afterAll(async () => {
  delete process.env.PAYMENT_MODE;
  await setHealthEnabled(wasEnabled);
  if (ids.venue) {
    await db.review.deleteMany({ where: { venueId: ids.venue } });
    await db.booking.deleteMany({ where: { venueId: ids.venue } });
    await db.venue.delete({ where: { id: ids.venue } });
  }
  await db.user.deleteMany({ where: { email: { in: [`${slug}@yopmail.com`, `lea-${slug}@yopmail.com`] } } });
  if (ids.activity) await db.activity.delete({ where: { id: ids.activity } });
});

describe("métier de santé", () => {
  it("impose ses règles, quoi que demande le formulaire", async () => {
    expect(await db.activity.findUnique({ where: { id: ids.activity } })).toMatchObject({ isHealth: true, commissionRate: 0, shopAllowed: false, clientNotes: false, requiresApproval: true });
  });

  it("ne change plus de nature une fois exercé", async () => {
    await expect(updateActivity(ids.activity, { ...input, isHealth: false })).rejects.toThrow("ne peut plus changer");
  });

  it("disparaît du public quand la santé est fermée", async () => {
    expect((await searchVenues({ q: slug, page: 1 })).venues).toHaveLength(1);
    await setHealthEnabled(false);
    try {
      expect(await getVenuePage(slug)).toBeNull();
      expect(await getBookingVenue(slug)).toBeNull();
      expect((await searchVenues({ q: slug, page: 1 })).venues).toHaveLength(0);
      expect((await listPublicActivities()).some((a) => a.id === ids.activity)).toBe(false);
      expect((await book()).status).toBe(400);
    } finally {
      await setHealthEnabled(true);
    }
    expect(await getVenuePage(slug)).toMatchObject({ isHealth: true, rating: null, health: { rpps: "00000000009" } });
  });
});

describe("rendez-vous en cabinet", () => {
  it("demande première visite ou suivi", async () => {
    const res = await book({});
    expect(res.status).toBe(400);
    expect(res.data.error).toContain("première visite");
  });

  it("confirme sans acompte, sans commission et sans message libre", async () => {
    const { status, id } = await book({ visitType: "FOLLOW_UP", patientName: "Louis Test", notes: "J'ai mal au dos" });
    expect(status).toBe(201);
    expect(await db.booking.findUnique({ where: { id } })).toMatchObject({
      status: "CONFIRMED", depositCents: 0, commissionCents: 0, notes: null, visitType: "FOLLOW_UP", patientName: "Louis Test",
    });
    expect((await getProAppointments({ venueId: ids.venue })).find((a) => a.patientName)).toMatchObject({ visitType: "Suivi", patientName: "Louis Test" });
  });

  it("ne garde ni note, ni motif libre du cabinet", async () => {
    const { id } = await book();
    await updateProAppointment(id, { venueId: ids.venue, status: "cancelled", notes: "Eczéma", cancellationReason: "Hospitalisé" });
    const saved = await db.booking.findUnique({ where: { id } });
    expect(saved?.status).toBe("CANCELLED");
    expect(JSON.stringify(saved)).not.toMatch(/Eczéma|Hospitalisé/);
  });

  it("refuse les avis", async () => {
    const { id } = await book();
    await db.booking.update({ where: { id }, data: { status: "COMPLETED" } });
    const patient = await db.user.create({ data: { email: `lea-${slug}@yopmail.com`, passwordHash: "x", firstName: "Léa", lastName: "Test" } });
    await expect(createReviewForBooking({ bookingId: id, rating: 5, comment: "Très bien" }, patient)).rejects.toThrow("professionnels de santé");
  });
});

describe("fiche patient et mise en ligne", () => {
  it("n'enregistre que l'identité et les coordonnées", async () => {
    const secret = { isVip: true, notes: "Allergie", techSheet: { sensitivities: "Psoriasis" } };
    const client = await createClientCRM({ venueId: ids.venue, firstName: "Paul", lastName: "Test", phone: "0600000001", email: "", ...secret });
    await updateClientCRM(client.id, { venueId: ids.venue, phone: "0600000002", ...secret });
    const rows = await db.customerCRM.findMany({ where: { venueId: ids.venue } });
    expect(JSON.stringify(rows)).toContain("0600000002");
    expect(JSON.stringify(rows)).not.toMatch(/Allergie|Psoriasis/);
  });

  it("repasse en vérification quand le numéro change, et exige un numéro pour publier", async () => {
    const e = await getEstablishmentSettings(ids.venue);
    const base = { ...e, siret: "73282932000074", phone: "0140000000", email: "cabinet@yopmail.com", openingHours: e.openingHours.map((o) => ({ ...o, dayOfWeek: o.dayIndex })) } as unknown as Parameters<typeof updateEstablishmentSettings>[1];
    const statusAfter = async (rpps: string) => {
      await updateEstablishmentSettings(ids.venue, { ...base, health: { ...e.health!, rpps } });
      return (await db.venue.findUnique({ where: { id: ids.venue } }))?.status;
    };
    expect(await statusAfter("00000000009")).toBe("PUBLISHED");
    expect(await statusAfter("")).toBe("PENDING_VALIDATION");
    await expect(updateAdminVenue(ids.venue, { status: "PUBLISHED" })).rejects.toThrow("RPPS");
    await statusAfter("00000000008");
    expect((await getAdminVenues({ search: slug })).find((v) => v.id === ids.venue)?.health?.rpps).toBe("00000000008");
    expect((await updateAdminVenue(ids.venue, { status: "PUBLISHED" })).status).toBe("PUBLISHED");
  });
});
