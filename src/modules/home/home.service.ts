import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { listPublicActivities } from "@/modules/activities/activity.service";
import { mediaUrl } from "@/modules/media/limits";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { listMarketplaceProducts, publicVenueWhere, type MarketplaceProduct } from "@/modules/shop/marketplace.service";
import type { ActivityIconId } from "@/modules/activities/icons";
import { summarizeVenue, VENUE_SUMMARY_SELECT, type VenueSummary } from "@/modules/venues/venue-summary";
import { readHomeSettings, type HomeSettings } from "./settings";


export interface HomeData {
  settings: HomeSettings;
  activities: { slug: string; name: string; icon: ActivityIconId; venueCount: number }[];
  venues: VenueSummary[];
  products: MarketplaceProduct[];
  productTotal: number;
  cities: { name: string; venueCount: number }[];
  /** Salon le mieux noté parmi ceux affichés. */
  featured: VenueSummary | null;
  totals: { venues: number; cities: number; products: number };
  /** Une personne par salon, avec un vrai portrait. */
  team: { id: string; name: string; role: string; image: string; salon: string; city: string; venueSlug: string }[];
  /** Une photo par salon, différente de sa photo principale. */
  gallery: { id: string; title: string; category: string; city: string; image: string; slug: string }[];
}

export interface NavigationData {
  activities: { slug: string; name: string }[];
  hasProducts: boolean;
}

export async function getHomeSettings(): Promise<HomeSettings> {
  return readHomeSettings((await getPlatformSettings()).homeSettings);
}

export async function updateHomeSettings(settings: HomeSettings): Promise<HomeSettings> {
  const { id } = await getPlatformSettings();
  await db.platformSetting.update({ where: { id }, data: { homeSettings: settings as unknown as Prisma.InputJsonObject } });
  return getHomeSettings();
}

const TEAM_SIZE = 10;
const GALLERY_SIZE = 4;
/** Silhouette donnée aux membres sans photo. */
const DEFAULT_AVATAR = "/images/artisans/avatar-default.webp";

const anyProducts = () => listMarketplaceProducts({ sort: "selection", page: 1 }, 1);

/** Menu : seuls les métiers réellement exercés, et « Produits » s'il y en a. */
export async function getNavigation(): Promise<NavigationData> {
  const [settings, activities, counts, products] = await Promise.all([
    getHomeSettings(),
    listPublicActivities(),
    db.venue.groupBy({ by: ["activityId"], where: await publicVenueWhere() }),
    anyProducts(),
  ]);
  const used = new Set(counts.map((c) => c.activityId));
  return {
    activities: activities.filter((a) => used.has(a.id)).slice(0, settings.menuActivities).map(({ slug, name }) => ({ slug, name })),
    hasProducts: products.total > 0,
  };
}

export async function getHomeData(now = new Date()): Promise<HomeData> {
  const settings = await getHomeSettings();
  const where = await publicVenueWhere();
  const activities = await listPublicActivities();
  const [allVenues, products, showcase, rows] = await Promise.all([
    db.venue.findMany({ where, select: { city: true, activityId: true } }),
    listMarketplaceProducts({ sort: "selection", page: 1 }, settings.productCount),
    // Portraits et réalisations : jamais ceux d'un cabinet de santé
    db.venue.findMany({
      where: { AND: [where, { NOT: { activity: { is: { isHealth: true } } } }] },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true, slug: true, name: true, city: true, images: true,
        activity: { select: { name: true } },
        staff: { where: { isActive: true, avatarUrl: { not: null }, NOT: { avatarUrl: DEFAULT_AVATAR } }, take: 1, select: { id: true, name: true, role: true, avatarUrl: true } },
      },
    }),
    db.venue.findMany({
      where,
      orderBy: [{ reviews: { _count: "desc" } }, { createdAt: "asc" }],
      take: settings.venueCount,
      select: VENUE_SUMMARY_SELECT,
    }),
  ]);
  const venues = await Promise.all(rows.map((v) => summarizeVenue(v, now)));
  const slotKey = (v: VenueSummary) => (v.nextSlot ? `${v.nextSlot.date} ${v.nextSlot.time}` : "9999");
  venues.sort((a, b) => slotKey(a).localeCompare(slotKey(b)));

  const cities = new Map<string, number>();
  for (const v of allVenues) cities.set(v.city, (cities.get(v.city) ?? 0) + 1);

  return {
    settings,
    activities: activities
      .map((a) => ({ slug: a.slug, name: a.name, icon: a.icon, venueCount: allVenues.filter((v) => v.activityId === a.id).length }))
      .filter((a) => a.venueCount > 0),
    venues,
    products: products.products,
    productTotal: products.total,
    featured: [...venues].filter((v) => v.image && v.rating !== null).sort((a, b) => b.rating! - a.rating! || b.reviewCount - a.reviewCount)[0] ?? null,
    totals: { venues: allVenues.length, cities: cities.size, products: products.total },
    team: showcase
      .flatMap((v) => v.staff.map((m) => ({ id: m.id, name: m.name, role: m.role, image: m.avatarUrl!, salon: v.name, city: v.city, venueSlug: v.slug })))
      .slice(0, TEAM_SIZE),
    gallery: showcase
      .filter((v) => v.images.length > 1)
      .slice(0, GALLERY_SIZE)
      .map((v) => ({ id: v.id, title: v.name, category: v.activity?.name ?? "", city: v.city, image: mediaUrl(v.images[1]), slug: v.slug })),
    cities: [...cities].map(([name, venueCount]) => ({ name, venueCount })).sort((a, b) => b.venueCount - a.venueCount || a.name.localeCompare(b.name, "fr")),
  };
}
