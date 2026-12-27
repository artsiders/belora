import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { GET as shopRoute } from "@/app/api/venues/[slug]/shop/route";
import { PATCH as orderActionRoute } from "@/app/api/pro/orders/[id]/route";
import { PATCH as adminShopRoute } from "@/app/api/admin/shop/route";
import { POST as uploadRoute } from "@/app/api/pro/media/route";
import { GET as mediaRoute } from "@/app/api/media/[id]/route";
import { createSaleTicketTransaction } from "@/modules/pro/checkout.service";
import { createProduct, updateProduct } from "@/modules/pro/products.service";
import { cancelByCustomer, createOrder, onBookingCancelled, processOrderDeadlines } from "@/modules/shop/orders.service";
import { applyStockOperation } from "@/modules/shop/stock.service";
import { productSchema } from "@/lib/validations/checkout.schema";
import { createOrderSchema } from "@/lib/validations/shop.schema";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";

const PHONE = "06 11 22 33 99";
let venueId: string;
let venueSlug: string;
let productId: string;
let settingId: string;
let savedPlatform: Prisma.JsonValue;
let uploads: string;

const setVenue = (shopSettings: Prisma.InputJsonObject) => db.venue.update({ where: { id: venueId }, data: { shopSettings: { enabled: true, ...shopSettings } } });
const setPlatform = (shopSettings: Prisma.InputJsonObject) => db.platformSetting.update({ where: { id: settingId }, data: { shopSettings } });
const stock = async () => {
  const p = await db.product.findUniqueOrThrow({ where: { id: productId } });
  return [p.stock, p.stockReserved];
};
const order = (quantity = 1, patch: Record<string, unknown> = {}) =>
  createOrder(
    createOrderSchema.parse({ venueId, items: [{ productId, quantity }], clientName: "Lina Boutique", clientPhone: PHONE, clientEmail: "lina@test-boutique.fr", ...patch }),
    null
  );
const act = (id: string, body: object) =>
  orderActionRoute(new Request(`http://localhost/api/pro/orders/${id}?venueId=${venueId}`, { method: "PATCH", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

beforeAll(async () => {
  uploads = await mkdtemp(path.join(tmpdir(), "belora-media-"));
  process.env.UPLOAD_DIR = uploads;
  const setting = await getPlatformSettings();
  settingId = setting.id;
  savedPlatform = setting.shopSettings;
  const owner = await db.user.findFirstOrThrow({ where: { email: "pro@yopmail.com" } });
  venueSlug = `boutique-test-${Date.now()}`;
  venueId = (
    await db.venue.create({
      data: {
        slug: venueSlug, name: "Boutique Test", ownerId: owner.id, status: "PUBLISHED",
        address: "1 rue du Test", postalCode: "75001", city: "Paris", latitude: 48.85, longitude: 2.35,
      },
    })
  ).id;
});

beforeEach(async () => {
  await db.productOrder.deleteMany({ where: { venueId } });
  await db.product.deleteMany({ where: { venueId } });
  await setPlatform({});
  await setVenue({});
  productId = (await createProduct(venueId, productSchema.parse({ name: "Shampoing doux", priceCents: 2000, stock: 5, isOnline: true }))).id;
});

afterAll(async () => {
  if (!venueId) return; // sans identifiant, le filtre viserait tous les salons
  await db.booking.deleteMany({ where: { venueId } });
  await db.venue.delete({ where: { id: venueId } });
  await db.platformSetting.update({ where: { id: settingId }, data: { shopSettings: savedPlatform ?? undefined } });
  await rm(uploads, { recursive: true, force: true });
});

describe("commandes de la boutique", () => {
  it("met le stock de côté, puis le rend à l'annulation", async () => {
    const o = await order(2);
    expect(await stock()).toEqual([3, 2]);
    await cancelByCustomer(o.token);
    expect(await stock()).toEqual([5, 0]);
    await expect(cancelByCustomer(o.token)).rejects.toThrow();
    expect(await stock()).toEqual([5, 0]);
  });

  it("ne vend jamais plus que le stock, même avec des commandes simultanées", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => order(1, { clientPhone: `06 00 00 00 0${i}`, clientEmail: "" }))
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    expect(await stock()).toEqual([0, 5]);
  });

  it("garde la réserve de sécurité hors ligne", async () => {
    await setVenue({ safetyStock: 4 });
    await expect(order(2)).rejects.toThrow(/1 maximum/);
    await order(1);
    await expect(order(1)).rejects.toThrow(/n'est plus disponible/);
  });

  it("limite les commandes en cours d'un même client, quel que soit le format du numéro", async () => {
    await setVenue({ maxOpenOrdersPerCustomer: 1 });
    await order(1, { clientEmail: "" });
    await expect(order(1, { clientEmail: "", clientPhone: "+33611223399" })).rejects.toThrow(/déjà des commandes/);
  });

  it("encaisse au prix commandé, rend ce qui n'est pas pris et fige la commission", async () => {
    await setPlatform({ commissionMode: "ALL", commissionRate: 0.1 });
    const o = await order(3);
    await updateProduct(venueId, productId, { priceCents: 9900 });
    await setPlatform({ commissionMode: "ALL", commissionRate: 0.5 });
    const line = await db.productOrderLine.findFirstOrThrow({ where: { orderId: o.id } });
    const sell = () =>
      createSaleTicketTransaction({
        venueId, clientName: "Lina Boutique", paymentMethod: "card", depositDeducted: 0, discountPercent: 0,
        items: [{ title: "x", type: "product", price: 1, quantity: 2, orderLineId: line.id }],
      });
    const ticket = await sell();
    expect(ticket.totalTtc).toBe(40);
    expect(await stock()).toEqual([3, 0]);
    const done = await db.productOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(done).toMatchObject({ status: "COLLECTED", commissionCents: 400 });
    await expect(sell()).rejects.toThrow(/n'est plus en cours/);
    expect(await stock()).toEqual([3, 0]);
  });

  it("vend en caisse sans toucher aux produits mis de côté", async () => {
    await order(4);
    const sell = (quantity: number) =>
      createSaleTicketTransaction({
        venueId, clientName: "Passage", paymentMethod: "cash", depositDeducted: 0, discountPercent: 0,
        items: [{ title: "Shampoing", type: "product", price: 20, quantity, productId }],
      });
    await expect(sell(2)).rejects.toThrow(/Stock insuffisant/);
    await sell(1);
    expect(await stock()).toEqual([0, 4]);
  });

  it("suit le parcours du salon et refuse les étapes impossibles", async () => {
    await setVenue({ autoAccept: false });
    const o = await order();
    expect(o.status).toBe("PENDING");
    expect((await act(o.id, { action: "accept" })).status).toBe(200);
    expect((await act(o.id, { action: "accept" })).status).toBe(409);
    expect((await act(o.id, { action: "ready" })).status).toBe(200);
    expect((await act(o.id, { action: "cancel", reason: "Produit abîmé" })).status).toBe(200);
    expect((await act(o.id, { action: "ready" })).status).toBe(409);
    expect(await stock()).toEqual([5, 0]);
  });

  it("expire les commandes non retirées", async () => {
    const o = await order(2);
    await db.productOrder.update({ where: { id: o.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await processOrderDeadlines();
    expect((await db.productOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("EXPIRED");
    expect(await stock()).toEqual([5, 0]);
  });

  it("suit l'annulation du rendez-vous selon le choix du salon", async () => {
    const customer = await db.customerCRM.create({ data: { venueId, firstName: "Lina", lastName: "B", phone: PHONE } });
    const staff = await db.staffMember.create({ data: { venueId, name: "Test", role: "Test", color: "#82385a" } });
    const category = await db.serviceCategory.create({ data: { venueId, name: "Test" } });
    const service = await db.service.create({ data: { venueId, categoryId: category.id, name: "Coupe", durationMinutes: 30, priceCents: 3000 } });
    const start = new Date(Date.now() + 5 * 86_400_000);
    const booking = await db.booking.create({
      data: {
        reference: `T-${Date.now()}`, venueId, customerId: customer.id, clientName: "Lina", clientPhone: PHONE, status: "CONFIRMED",
        totalPriceCents: 3000, remainingCents: 3000,
        items: { create: { serviceId: service.id, staffId: staff.id, startTime: start, endTime: new Date(start.getTime() + 1_800_000), priceCents: 3000 } },
      },
    });
    await setVenue({ bookingDiscountPercent: 10 });
    const kept = await order(1, { bookingId: booking.id });
    const row = await db.productOrder.findUniqueOrThrow({ where: { id: kept.id } });
    expect(row).toMatchObject({ totalCents: 1800, subtotalCents: 2000, bookingId: booking.id, pickupFrom: start });
    await onBookingCancelled(booking.id);
    expect(await db.productOrder.findUniqueOrThrow({ where: { id: kept.id } })).toMatchObject({ status: "CONFIRMED", bookingId: null });

    const other = await order(1, { bookingId: booking.id });
    await setVenue({ onBookingCancelled: "CANCEL" });
    await onBookingCancelled(booking.id);
    expect((await db.productOrder.findUniqueOrThrow({ where: { id: other.id } })).status).toBe("CANCELLED");

    // Le rendez-vous d'une autre personne ne peut pas servir au retrait
    await expect(order(1, { bookingId: booking.id, clientPhone: "06 99 99 99 99", clientEmail: "" })).rejects.toThrow(/rendez-vous/);
  });
});

describe("mise en ligne et contrôle", () => {
  const publicShop = async () =>
    (await (await shopRoute(new Request("http://localhost"), { params: Promise.resolve({ slug: venueSlug }) })).json()).shop;

  it("ferme la boutique selon chaque niveau de réglage", async () => {
    expect((await publicShop()).products).toHaveLength(1);
    await setPlatform({ enabled: false });
    expect(await publicShop()).toBeNull();
    await setPlatform({});
    await db.venue.update({ where: { id: venueId }, data: { shopBlocked: true } });
    expect(await publicShop()).toBeNull();
    await expect(order()).rejects.toThrow(/pas ouverte/);
    await db.venue.update({ where: { id: venueId }, data: { shopBlocked: false } });
  });

  it("masque un produit en attente de contrôle et refuse les termes interdits", async () => {
    await expect(updateProduct(venueId, productId, { name: "Huile CBD" })).rejects.toThrow(/CBD/);
    await setPlatform({ moderation: "ALL" });
    await updateProduct(venueId, productId, { description: "Nouvelle description" });
    expect((await publicShop()).products).toHaveLength(0);
    await expect(order()).rejects.toThrow(/plus en vente/);
  });

  it("n'expose ni le stock exact ni les données internes", async () => {
    const [p] = (await publicShop()).products;
    expect(p).not.toHaveProperty("stock");
    expect(p).not.toHaveProperty("moderationNote");
    expect(p.hint).toBeNull();
  });

  it("réserve les réglages à l'administration et valide leur cohérence", async () => {
    const send = (email: string, body: object) =>
      adminShopRoute(new Request(`http://localhost/api/admin/shop?adminEmail=${email}`, { method: "PATCH", body: JSON.stringify(body) }));
    expect((await send("pro@yopmail.com", {})).status).toBe(403);
    expect((await send("admin@yopmail.com", { commissionMinCents: 500, commissionMaxCents: 100 })).status).toBe(400);
    expect((await send("admin@yopmail.com", { commissionMode: "ALL" })).status).toBe(200);
  });

  it("tient le journal du stock, commandes comprises dans l'inventaire", async () => {
    await order(2);
    await applyStockOperation(venueId, productId, { type: "COUNT", quantity: 10 });
    expect(await stock()).toEqual([8, 2]);
    await applyStockOperation(venueId, productId, { type: "LOSS", quantity: 1, note: "Flacon cassé" });
    expect(await stock()).toEqual([7, 2]);
    await expect(applyStockOperation(venueId, productId, { type: "COUNT", quantity: 1 })).rejects.toThrow(/mises de côté/);
    const sum = await db.stockMovement.aggregate({ where: { productId }, _sum: { delta: true } });
    expect(sum._sum.delta).toBe(7);
  });

  it("ré-encode les images et refuse les faux fichiers", async () => {
    const send = (file: File) => {
      const form = new FormData();
      form.set("file", file);
      return uploadRoute(new Request(`http://localhost/api/pro/media?venueId=${venueId}`, { method: "POST", body: form }));
    };
    expect((await send(new File(["<svg onload=alert(1)>"], "x.png", { type: "image/png" }))).status).toBe(400);
    const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#a66" } }).png().toBuffer();
    const res = await send(new File([new Uint8Array(png)], "photo.png", { type: "image/png" }));
    expect(res.status).toBe(201);
    const { image } = await res.json();
    expect(image).toMatchObject({ width: 1600, height: 800 });
    const get = (id: string) => mediaRoute(new Request("http://localhost"), { params: Promise.resolve({ id }) });
    expect((await get(image.id)).headers.get("content-type")).toBe("image/webp");
    expect((await get("../../etc/passwd")).status).toBe(404);
    await updateProduct(venueId, productId, { images: [image.id] });
    await expect(updateProduct(venueId, productId, { images: ["inconnue"] })).rejects.toThrow(/introuvable/);
  });
});
