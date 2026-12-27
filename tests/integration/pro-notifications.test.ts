import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { GET, PATCH } from "@/app/api/pro/notifications/route";
import { cancelBookingByCustomer } from "@/modules/account/account.service";
import { updateAdminBookingStatus } from "@/modules/admin/admin.service";
import { getProNotifications, markNotificationsSeen } from "@/modules/pro/notifications.service";
import { updateProAppointment } from "@/modules/pro/pro-agenda.service";
import { applyVenueAction, cancelByCustomer } from "@/modules/shop/orders.service";

const slug = `cloche-${Date.now()}`;
const HOUR = 3_600_000;
let ownerId: string;
let venueId: string;
let otherVenueId: string;
let serviceId: string;
let staffId: string;
let n = 0;

const venueData = (name: string): Prisma.VenueUncheckedCreateInput => ({
  slug: `${slug}-${name}`, name, address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 0, longitude: 0, ownerId, shopSettings: { enabled: true },
});
const booking = (clientName: string, data: Partial<Prisma.BookingUncheckedCreateInput> = {}) => {
  const startTime = new Date("2030-06-03T22:30:00Z"); // le 4 juin à 0h30, à Paris
  return db.booking.create({
    data: {
      reference: `#${slug}-${++n}`, venueId, clientName, clientPhone: "0600000000", clientEmail: `${slug}@yopmail.com`, totalPriceCents: 5000,
      items: { create: { serviceId, staffId, startTime, endTime: new Date(startTime.getTime() + HOUR), priceCents: 5000 } }, ...data,
    },
  });
};
const order = (clientName: string, data: Partial<Prisma.ProductOrderUncheckedCreateInput> = {}) =>
  db.productOrder.create({
    data: {
      reference: `CMD-${slug}-${++n}`, publicToken: `${slug}-${n}`, venueId, clientName, clientPhone: "0600000000", subtotalCents: 2000, totalCents: 2000,
      pickupFrom: new Date(), expiresAt: new Date(Date.now() + 48 * HOUR),
      lines: { create: { name: "Huile", unitPriceCents: 1000, vatRateBps: 2000, quantity: 2, stockTracked: false } }, ...data,
    },
  });
const titles = async (clientName: string) =>
  (await getProNotifications(venueId, ownerId)).items.filter((i) => i.clientName === clientName).map((i) => i.title).sort();

beforeAll(async () => {
  ownerId = (await db.user.create({ data: { email: `${slug}@yopmail.com`, firstName: "A", lastName: "B", role: "PRO" } })).id;
  venueId = (await db.venue.create({ data: venueData("a") })).id;
  otherVenueId = (await db.venue.create({ data: venueData("b") })).id;
  staffId = (await db.staffMember.create({ data: { venueId, name: "Zoé", role: "Coiffeuse", color: "#82385a" } })).id;
  const category = await db.serviceCategory.create({ data: { venueId, name: "Coupes" } });
  serviceId = (await db.service.create({ data: { venueId, categoryId: category.id, name: "Coupe", durationMinutes: 60, priceCents: 5000 } })).id;
});

afterAll(async () => {
  if (!venueId) return; // sans identifiant, le filtre viserait tous les salons
  await db.booking.deleteMany({ where: { venueId } });
  await db.venue.deleteMany({ where: { id: { in: [venueId, otherVenueId] } } });
  await db.user.deleteMany({ where: { id: ownerId } });
});

describe("Notifications du salon", () => {
  it("annonce une réservation en ligne, avec le jour du salon, mais pas une saisie du salon", async () => {
    await booking("En ligne");
    await booking("Au comptoir", { channel: "IN_SALON" });
    await booking("Paiement en cours", { status: "PENDING_PAYMENT" });
    const { items } = await getProNotifications(venueId, ownerId);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "BOOKING_NEW", clientName: "En ligne", detail: "Coupe", href: "/pro/agenda?date=2030-06-04" });
  });

  it("annonce l'annulation du client ou de Prestalinea, pas celle du salon", async () => {
    const [client, platform, venue] = [await booking("Client annule"), await booking("Plateforme annule"), await booking("Salon annule")];
    await cancelBookingByCustomer(client.id, (await db.user.findUniqueOrThrow({ where: { id: ownerId } })) as never);
    await updateAdminBookingStatus(platform.id, { status: "CANCELLED" });
    await updateProAppointment(venue.id, { venueId, status: "cancelled" });
    expect(await db.booking.findUnique({ where: { id: venue.id } })).toMatchObject({ status: "CANCELLED", cancelledBy: "VENUE" });
    expect(await titles("Client annule")).toEqual(["Nouvelle réservation", "Rendez-vous annulé par le client"]);
    expect(await titles("Plateforme annule")).toEqual(["Nouvelle réservation", "Rendez-vous annulé par Prestalinea"]);
    expect(await titles("Salon annule")).toEqual(["Nouvelle réservation"]);
  });

  it("annonce les commandes, sans doublon quand le rendez-vous lié est annulé", async () => {
    await order("À accepter", { status: "PENDING" });
    await order("Oubliée", { status: "EXPIRED", closedAt: new Date() });
    const byClient = await order("Client renonce");
    const byVenue = await order("Salon renonce");
    const linked = await booking("Avec produits", { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "CLIENT" });
    await order("Avec produits", { bookingId: linked.id, status: "CANCELLED", closedAt: new Date() });
    await cancelByCustomer(byClient.publicToken);
    await applyVenueAction(venueId, byVenue.id, { action: "cancel" } as never);
    expect(await titles("À accepter")).toEqual(["Commande à accepter"]);
    expect(await titles("Oubliée")).toEqual(["Commande non retirée à temps", "Nouvelle commande"]);
    expect(await titles("Client renonce")).toEqual(["Commande annulée par le client", "Nouvelle commande"]);
    expect(await titles("Salon renonce")).toEqual(["Nouvelle commande"]);
    expect(await titles("Avec produits")).toEqual(["Nouvelle commande", "Nouvelle réservation", "Rendez-vous annulé par le client"]);
    expect((await getProNotifications(venueId, ownerId)).items.find((i) => i.clientName === "Client renonce")?.detail).toBe("2 × Huile");
  });

  it("retient la lecture par salon, sans jamais revenir en arrière ni dépasser maintenant", async () => {
    expect((await getProNotifications(venueId, ownerId)).seenAt).toBeNull();
    const now = new Date();
    await markNotificationsSeen(venueId, ownerId, now);
    await markNotificationsSeen(venueId, ownerId, new Date(now.getTime() - HOUR));
    expect((await getProNotifications(venueId, ownerId)).seenAt).toBe(now.toISOString());
    await markNotificationsSeen(venueId, ownerId, new Date(Date.now() + HOUR));
    expect(Date.parse((await getProNotifications(venueId, ownerId)).seenAt!)).toBeLessThanOrEqual(Date.now());
    expect(await getProNotifications(otherVenueId, ownerId)).toMatchObject({ items: [], seenAt: null });
  });

  it("oublie ce qui a plus de 30 jours et répond par l'API", async () => {
    await booking("Ancienne", { createdAt: new Date(Date.now() - 31 * 24 * HOUR) });
    const res = await GET(new Request(`http://localhost/api/pro/notifications?venueId=${venueId}`));
    expect(res.status).toBe(200);
    expect((await res.json()).items.some((i: { clientName: string }) => i.clientName === "Ancienne")).toBe(false);
    const patch = await PATCH(new Request(`http://localhost/api/pro/notifications?venueId=${venueId}`, { method: "PATCH", body: JSON.stringify({ seenAt: "hier" }) }));
    expect([400, 401]).toContain(patch.status);
  });
});
