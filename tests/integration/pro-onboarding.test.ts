import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../../src/lib/db";
import { POST as registerPro } from "../../src/app/api/auth/register-pro/route";
import { completeVenueSchema } from "../../src/lib/validations/onboarding.schema";
import { completeVenueProfile } from "../../src/modules/pro/onboarding.service";
import { locatePendingVenues } from "../../src/modules/venues/geocoding.service";
import { getVenuePage } from "../../src/modules/venues/venue-page.service";

const email = "onboarding.test@prestalinea.com";
const clean = () => db.user.deleteMany({ where: { email } });

describe("Inscription courte d'un salon", () => {
  let venueId = "";
  let userId = "";
  let slug = "";
  beforeAll(clean);
  afterAll(clean);
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("crée un brouillon invisible avec trois champs", async () => {
    const res = await registerPro(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ email, password: "Motdepasse9", venueName: "Salon Onboarding Test" }) }));
    expect(res.status).toBe(201);
    const { user } = await res.json();
    [venueId, userId, slug] = [user.venueId, user.id, user.venueSlug];
    expect(await db.venue.findUnique({ where: { id: venueId } })).toMatchObject({ status: "DRAFT", address: "" });
    expect(await getVenuePage(slug)).toBeNull();
  });

  it("met le salon en ligne une fois complété, et une seule fois", async () => {
    const activity = await db.activity.findFirstOrThrow({ where: { isActive: true, requiresApproval: false } });
    const input = completeVenueSchema.parse({ activityId: activity.id, firstName: "Claire", lastName: "Test", phone: "0601020304", address: "1 rue du Test", postalCode: "69001", city: "Lyon" });
    await expect(completeVenueProfile(venueId, "quelqu-un-d-autre", input)).rejects.toMatchObject({ status: 403 });
    expect(await completeVenueProfile(venueId, userId, input)).toEqual({ status: "PUBLISHED" });
    expect((await getVenuePage(slug))?.name).toBe("Salon Onboarding Test");
    expect((await db.staffMember.findFirst({ where: { venueId } }))?.name).toBe("Claire Test");
    await expect(completeVenueProfile(venueId, userId, input)).rejects.toMatchObject({ status: 409 });
  });

  it("place sur la carte un salon resté sans position", async () => {
    // Service coupé pendant l'inscription : la fiche est en ligne, sans position, et reste à localiser
    expect(await db.venue.findUnique({ where: { id: venueId } })).toMatchObject({ latitude: 0, longitude: 0, geocodedAt: null });
    vi.stubEnv("GEOCODING_URL", "https://adresses.test/search");
    vi.stubGlobal("fetch", async () => Response.json({ features: [{ geometry: { coordinates: [4.83, 45.76] }, properties: { score: 0.9, type: "housenumber", postcode: "69001" } }] }));
    expect(await locatePendingVenues()).toBe(1);
    expect(await db.venue.findUnique({ where: { id: venueId } })).toMatchObject({ latitude: 45.76, longitude: 4.83 });
    expect(await locatePendingVenues()).toBe(0);
  });

  it("ne laisse pas un gérant republier un salon dépublié par l'administration", async () => {
    await db.venue.update({ where: { id: venueId }, data: { status: "DRAFT" } });
    const input = completeVenueSchema.parse({ activityId: "x", firstName: "Claire", lastName: "Test", phone: "0601020304", address: "1 rue du Test", postalCode: "69001", city: "Lyon" });
    await expect(completeVenueProfile(venueId, userId, input)).rejects.toMatchObject({ status: 409 });
  });
});
