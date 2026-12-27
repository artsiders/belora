import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AvailabilityService } from "@/modules/availability/availability.service";
import { createBookingTransaction } from "@/modules/booking/booking.service";
import { createManualProAppointment, updateProAppointment } from "@/modules/pro/pro-agenda.service";
import { createResource, removeResource, updateResource } from "@/modules/pro/resources.service";
import { createProService, duplicateProService, getProServicesCatalog, updateProService } from "@/modules/pro/settings.service";

const slug = `capacite-${Date.now()}`;
const DATE = new Date(Date.now() + 20 * 24 * 3_600_000).toISOString().slice(0, 10);
const NEXT = new Date(Date.now() + 21 * 24 * 3_600_000).toISOString().slice(0, 10);
const day = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

let ownerId: string, venueId: string, categoryId: string, zoe: string, max: string;
let cut: string, color: string, massage: string, cabin: string;

const slots = async (serviceIds: string[], staffId?: string) =>
  (await AvailabilityService.getAvailableSlots({ venueId, serviceIds, date: DATE, staffId })).slots;
/** Instant UTC d'une heure du salon (UTC toute l'année, pour rester lisible). */
const at = (time: string, date = DATE) => `${date}T${time}:00.000Z`;
const book = (startTime: string, serviceIds: string[], staffId?: string, n = 1) =>
  createBookingTransaction({ venueId, serviceIds, staffId, startTime, customer: { name: `Client ${n}`, email: `c${n}-${slug}@yopmail.com`, phone: `06000000${10 + n}` } });
const manual = (startTime: string, serviceId: string, staffId: string, resourceId?: string) =>
  createManualProAppointment({ venueId, serviceId, staffId, resourceId, date: DATE, startTime, clientName: "Anne Salon", clientPhone: "0611111111" });

beforeAll(async () => {
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, firstName: "A", lastName: "B", role: "PRO" } })).id;
  const venue = await db.venue.create({
    data: {
      slug, name: "Capacité", address: "1 rue Test", city: "Paris", postalCode: "75001", latitude: 0, longitude: 0, status: "PUBLISHED",
      ownerId, timezone: "UTC", slotStepMinutes: 15, bufferMinutes: 0, minBookingNoticeMinutes: 0, maxBookingAdvanceDays: 60,
      onlineBookingEnabled: true, allowStaffChoice: true,
      openingHours: { create: [DATE, NEXT].map((d) => ({ dayOfWeek: day(d), isOpen: true, openTime: "09:00", closeTime: "18:00" })) },
    },
  });
  venueId = venue.id;
  categoryId = (await db.serviceCategory.create({ data: { venueId, name: "Tout", order: 1 } })).id;
  const staff = async (name: string, days: string[]) =>
    (await db.staffMember.create({
      data: { venueId, name, role: "Coiffeur", color: "#82385a", schedules: { create: days.map((d) => ({ dayOfWeek: day(d), plannedStart: "09:00", plannedEnd: "18:00" })) } },
    })).id;
  max = await staff("Max", [NEXT]); // créé en premier, mais absent le jour testé
  zoe = await staff("Zoé", [DATE, NEXT]);
  cabin = (await createResource(venueId, { name: "Cabine 1", type: "Cabine" })).id;
  const service = (name: string, durationMinutes: number, extra = {}) =>
    createProService(venueId, { name, categoryId, durationMinutes, priceEuros: 40, ...extra }).then((s) => s.id);
  cut = await service("Coupe", 30);
  color = await service("Couleur", 90, { breakDurationMinutes: 30 });
  massage = await service("Massage", 60, { requiredResourceIds: [cabin] });
});

beforeEach(async () => {
  if (!venueId) throw new Error("Salon de test absent.");
  await db.booking.deleteMany({ where: { venueId } });
  await db.staffTimeOff.deleteMany({ where: { staffId: { in: [zoe, max] } } });
});

afterAll(async () => {
  if (!venueId) return; // sans identifiant, Prisma effacerait les rendez-vous de tous les salons
  await db.booking.deleteMany({ where: { venueId } });
  await db.venue.delete({ where: { id: venueId } });
  await db.user.delete({ where: { id: ownerId } });
});

describe("Réservation en ligne", () => {
  it("n'accepte qu'un client sur cinq demandes simultanées pour la même personne", async () => {
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => book(at("10:00"), [cut], zoe, n)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect(r.reason.message).toContain("Ce créneau vient d'être réservé");
    expect(await db.booking.count({ where: { venueId } })).toBe(1);
  });

  it("accepte autant de clients que de personnes présentes", async () => {
    const results = await Promise.allSettled([1, 2, 3].map((n) => book(at("10:00", NEXT), [cut], undefined, n)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const items = await db.bookingItem.findMany({ where: { booking: { venueId } } });
    expect(new Set(items.map((i) => i.staffId))).toEqual(new Set([zoe, max]));
  });

  it("ne confie jamais le client à une personne absente", async () => {
    const { booking } = await book(at("10:00"), [cut]);
    expect(booking.staffId).toBe(zoe);
    await expect(book(at("11:00"), [cut], max)).rejects.toThrow("n'est pas proposé");
    await db.staffTimeOff.create({ data: { staffId: zoe, startDate: new Date(at("00:00")), endDate: new Date(at("23:00")) } });
    await expect(book(at("14:00"), [cut])).rejects.toThrow("n'est pas proposé");
  });

  it("refuse un horaire hors ouverture", async () => {
    await expect(book(at("07:00"), [cut])).rejects.toThrow("n'est pas proposé");
    await expect(book(at("17:45"), [cut])).rejects.toThrow("n'est pas proposé");
  });
});

describe("Temps de pose", () => {
  it("propose une coupe pendant la pose, et rien d'autre autour", async () => {
    await book(at("10:00"), [color], zoe); // pose de 10:30 à 11:00
    const times = (await slots([cut], zoe)).map((s) => s.time);
    expect(times).toContain("10:30");
    for (const t of ["09:45", "10:00", "10:15", "10:45", "11:00", "11:15"]) expect(times).not.toContain(t);
    await book(at("10:30"), [cut], zoe, 2);
    await expect(book(at("10:30"), [cut], zoe, 3)).rejects.toThrow("Ce créneau vient d'être réservé");
  });

  it("vaut aussi dans l'agenda du salon, et suit un rendez-vous déplacé", async () => {
    const apt = await manual("10:00", color, zoe);
    expect(apt).toMatchObject({ pauseStart: "10:30", pauseEnd: "11:00" });
    await manual("10:30", cut, zoe);
    await expect(manual("11:00", cut, zoe)).rejects.toThrow("déjà un rendez-vous");
    const moved = await updateProAppointment(apt.id, { venueId, startTime: "14:00" });
    expect(moved).toMatchObject({ endTime: "15:30", pauseStart: "14:30", pauseEnd: "15:00" });
  });
});

describe("Cabines", () => {
  it("bloque le créneau quand la cabine est prise, même si une personne est libre", async () => {
    const { booking } = await book(at("10:00", NEXT), [massage], zoe);
    expect(booking.items[0].resourceId).toBe(cabin);
    await expect(book(at("10:30", NEXT), [massage], max, 2)).rejects.toThrow("Ce créneau vient d'être réservé");
    await book(at("10:30", NEXT), [cut], max, 2); // sans cabine : possible
    await book(at("11:00", NEXT), [massage], max, 3);
  });

  it("est attribuée toute seule dans l'agenda, et refusée si elle est prise", async () => {
    expect((await manual("10:00", massage, zoe)).resourceId).toBe(cabin);
    await expect(manual("10:30", massage, max)).rejects.toThrow("Aucune cabine");
    await expect(manual("10:30", cut, max, cabin)).rejects.toThrow("déjà pris");
  });

  it("vérifie la place quand un rendez-vous annulé est rétabli ou change de personne", async () => {
    const first = await manual("10:00", cut, zoe);
    await updateProAppointment(first.id, { venueId, status: "cancelled" });
    const second = await manual("10:00", cut, zoe);
    await expect(updateProAppointment(first.id, { venueId, status: "confirmed" })).rejects.toThrow("déjà un rendez-vous");
    const third = await manual("10:00", cut, max);
    await expect(updateProAppointment(third.id, { venueId, staffId: zoe })).rejects.toThrow("déjà un rendez-vous");
    expect((await updateProAppointment(second.id, { venueId, status: "completed" })).status).toBe("completed");
  });

  it("ne se retire pas si une prestation ou un rendez-vous en dépend", async () => {
    await expect(removeResource(venueId, cabin)).rejects.toThrow("« Massage »");
    const extra = (await createResource(venueId, { name: "Fauteuil", type: "Fauteuil" })).id;
    await updateResource(venueId, extra, { name: "Fauteuil 1", type: "Fauteuil" });
    await manual("10:00", cut, zoe, extra);
    await expect(removeResource(venueId, extra)).rejects.toThrow("rendez-vous à venir");
    await db.booking.deleteMany({ where: { venueId } });
    expect((await removeResource(venueId, extra)).isActive).toBe(false);
    await expect(updateResource("autre-salon", cabin, { name: "Pris", type: "Cabine" })).rejects.toThrow("introuvable");
  });
});

describe("Réglages d'une prestation", () => {
  it("enregistre la pose, les personnes et les cabines, et les garde à la copie", async () => {
    await updateProService(venueId, color, { breakStartMinutes: 45, assignedStaffIds: [zoe], requiredResourceIds: [cabin] });
    const expected = { breakDurationMinutes: 30, breakStartMinutes: 45, assignedStaffIds: [zoe], requiredResourceIds: [cabin] };
    expect((await getProServicesCatalog(venueId)).services.find((s) => s.id === color)).toMatchObject(expected);
    expect(await duplicateProService(venueId, color)).toMatchObject(expected);
    // Un autre champ modifié ne touche pas à ces réglages
    expect(await updateProService(venueId, color, { name: "Couleur végétale" })).toMatchObject(expected);
    await expect(book(at("10:00", NEXT), [color], max)).rejects.toThrow("n'est pas proposé");
    await expect(updateProService(venueId, color, { breakDurationMinutes: 90 })).rejects.toThrow("plus court");
    await expect(updateProService(venueId, color, { assignedStaffIds: ["inconnu"] })).rejects.toThrow("introuvable");
  });
});
