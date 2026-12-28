import { readFile } from "node:fs/promises";
import path from "node:path";
import { Role, type Prisma, type PrismaClient } from "@prisma/client";
import { listPublicActivities } from "../../src/modules/activities/activity.service";
import { HEALTH_ACTIVITY_RULES, type HealthDetails } from "../../src/modules/health/health";
import { saveImage } from "../../src/modules/media/media.service";
import { ATELIER_PRODUCTS, DEMO_VENUES, EXISTING_VENUES, type DemoProduct, type DemoVenue } from "./demo-venues";
import { HEALTH_ACTIVITIES, HEALTH_VENUES } from "./health-venues";

const DAY = 24 * 3_600_000;
const COLORS = ["#82385a", "#27272a", "#a04f6d"]; // couleurs d'agenda

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const shopSettings = (shop: { intro: string; bookingDiscountPercent?: number; prepHours?: number } | null) =>
  shop ? ({ enabled: true, ...shop } as Prisma.InputJsonObject) : undefined;

/** Même enregistrement que l'envoi d'une photo par un salon : fichier ré-encodé et référencé en base. */
async function addImage(venueId: string, name: string) {
  const bytes = await readFile(path.join(__dirname, "..", "seed-assets", `${name}.webp`));
  return (await saveImage(venueId, new File([new Uint8Array(bytes)], `${name}.webp`, { type: "image/webp" }))).id;
}

async function addProducts(prisma: PrismaClient, venueId: string, brand: string, products: DemoProduct[]) {
  for (const [order, p] of products.entries()) {
    const data = {
      brand, order, category: p.category, priceCents: p.price * 100, size: p.size, stock: p.stock === undefined ? 10 : p.stock,
      description: p.description, usageTips: p.usage, isOnline: true, isFeatured: Boolean(p.featured), images: [await addImage(venueId, p.image)],
    };
    // Les produits déjà créés pour la caisse sont complétés, les autres ajoutés
    const existing = await prisma.product.findFirst({ where: { venueId, name: p.name } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { venueId, name: p.name, ...data } });
  }
}

async function createDemoVenue(prisma: PrismaClient, v: DemoVenue & { health?: HealthDetails }, n: number, activityId: string | undefined, passwordHash: string) {
  const [firstName, ...rest] = v.staff[0].name.split(" ");
  const email = `${v.slug}@yopmail.com`;
  const owner = await prisma.user.create({
    data: { email, passwordHash, firstName, lastName: rest.join(" "), phone: v.phone, role: Role.PRO, emailVerified: new Date() },
  });
  const venue = await prisma.venue.create({
    data: {
      slug: v.slug, name: v.name, tagline: v.tagline, description: v.description, address: v.address, postalCode: v.postalCode, city: v.city,
      latitude: v.lat, longitude: v.lng, phone: v.phone, email, ownerId: owner.id, onlinePaymentMode: "NONE",
      activityId, shopSettings: shopSettings(v.shop), healthDetails: v.health,
      openingHours: { create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, openTime: v.open, closeTime: v.close, isOpen: v.days.includes(dayOfWeek) })) },
    },
  });
  const images = await Promise.all(v.images.map((name) => addImage(venue.id, name)));
  await prisma.venue.update({ where: { id: venue.id }, data: { images } });

  const staff = [];
  for (const [i, s] of v.staff.entries()) {
    staff.push(
      await prisma.staffMember.create({
        data: {
          venueId: venue.id, userId: i === 0 ? owner.id : null, name: s.name, role: s.role, color: COLORS[i % COLORS.length], avatarUrl: s.avatar ?? "/images/artisans/avatar-default.webp",
          schedules: { create: v.days.map((dayOfWeek) => ({ dayOfWeek, plannedStart: v.open, plannedEnd: v.close, breakStart: "13:00", breakEnd: "14:00" })) },
        },
      })
    );
  }

  const services = [];
  for (const [order, c] of v.services.entries()) {
    const category = await prisma.serviceCategory.create({ data: { venueId: venue.id, name: c.category, order } });
    for (const [i, [name, durationMinutes, price, description]] of c.items.entries()) {
      services.push(
        await prisma.service.create({
          data: { venueId: venue.id, categoryId: category.id, name, description, durationMinutes, priceCents: price * 100, depositRequired: false, order: i },
        })
      );
    }
  }

  // Un avis porte toujours sur un rendez-vous terminé
  for (const [i, [authorName, rating, comment, reply]] of v.reviews.entries()) {
    const service = services[i % services.length];
    const startTime = new Date(Date.now() - (9 + i * 13 + n) * DAY);
    startTime.setUTCHours(0, minutes(v.open) + i * 60, 0, 0);
    const createdAt = new Date(startTime.getTime() + 2 * DAY);
    const booking = await prisma.booking.create({
      data: {
        reference: `#DEMO-${n + 1}${String(i + 1).padStart(2, "0")}`, venueId: venue.id, clientName: authorName, clientPhone: "06 00 00 00 00",
        status: "COMPLETED", totalPriceCents: service.priceCents, depositCents: 0, remainingCents: service.priceCents, paymentStatus: "SUCCEEDED",
        items: { create: { serviceId: service.id, staffId: staff[i % staff.length].id, startTime, endTime: new Date(startTime.getTime() + service.durationMinutes * 60_000), priceCents: service.priceCents } },
      },
    });
    await prisma.review.create({ data: { venueId: venue.id, bookingId: booking.id, authorName, rating, comment, reply, replyAt: reply ? createdAt : null, createdAt } });
  }

  await addProducts(prisma, venue.id, v.brand, v.products);
  return venue;
}

export async function seedDemoVenues(prisma: PrismaClient, passwordHash: string) {
  const activities = new Map((await listPublicActivities()).map((a) => [a.slug, a.id]));

  for (const [slug, extra] of Object.entries(EXISTING_VENUES)) {
    const venue = await prisma.venue.findUniqueOrThrow({ where: { slug } });
    const images = await Promise.all(extra.images.map((n) => addImage(venue.id, n)));
    await prisma.venue.update({ where: { slug }, data: { images, activityId: activities.get(extra.activity), shopSettings: shopSettings(extra.shop) } });
    if (extra.shop) await addProducts(prisma, venue.id, "Atelier Botanique", ATELIER_PRODUCTS);
  }

  for (const [n, v] of DEMO_VENUES.entries()) await createDemoVenue(prisma, v, n, activities.get(v.activity), passwordHash);
  return { venues: DEMO_VENUES.length, products: ATELIER_PRODUCTS.length + DEMO_VENUES.reduce((acc, v) => acc + v.products.length, 0) };
}

/** Métiers de santé et cabinets fictifs. N'efface rien et ne recrée pas ce qui existe. */
export async function seedHealthVenues(prisma: PrismaClient, passwordHash: string) {
  const ids = new Map<string, string>();
  for (const a of HEALTH_ACTIVITIES) {
    const activity = await prisma.activity.upsert({ where: { slug: a.slug }, update: {}, create: { ...a, ...HEALTH_ACTIVITY_RULES, isHealth: true, vatRateBps: 0 } });
    ids.set(a.slug, activity.id);
  }
  const plan = await prisma.subscriptionPlan.findFirst({ where: { slug: "maison-equipe" } });
  const created: string[] = [];
  for (const [i, v] of HEALTH_VENUES.entries()) {
    if (await prisma.venue.findUnique({ where: { slug: v.slug } })) continue;
    const venue = await createDemoVenue(prisma, v, DEMO_VENUES.length + i, ids.get(v.activity), passwordHash);
    if (plan) await prisma.venueSubscription.create({ data: { venueId: venue.id, planId: plan.id, status: "ACTIVE", isComplimentary: true } });
    created.push(v.name);
  }
  const setting = await prisma.platformSetting.findFirst();
  if (setting) await prisma.platformSetting.update({ where: { id: setting.id }, data: { healthEnabled: true } });
  else await prisma.platformSetting.create({ data: { healthEnabled: true } });
  return { created };
}
