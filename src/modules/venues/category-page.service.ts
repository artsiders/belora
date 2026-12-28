import { db } from "@/lib/db";
import { venueSearchSchema } from "@/lib/validations/venue-search.schema";
import { listPublicActivities } from "@/modules/activities/activity.service";
import type { ActivityIconId } from "@/modules/activities/icons";
import { publicVenueWhere } from "@/modules/shop/marketplace.service";
import { searchVenues, searchWhere, type SearchVenue } from "./venue-search.service";
import { averageRating, lowestPrice } from "./venue-summary";

const VENUES_SHOWN = 4;
const SERVICES_SHOWN = 10;

export interface CategoryPageData {
  activity: { slug: string; name: string; isHealth: boolean };
  /** Métiers exercés par au moins un salon, plus celui de la page. */
  activities: { slug: string; name: string; icon: ActivityIconId }[];
  venues: SearchVenue[];
  stats: { venues: number; cities: number; services: number; fromCents: number | null; rating: number | null; reviews: number };
  /** Photo : celle d'un salon de la ville. */
  cities: { name: string; venueCount: number; image: string | null }[];
  /** Prestations réellement proposées, les plus réservées d'abord. */
  services: { name: string; fromCents: number; venueCount: number }[];
}

/** Page d'un métier ; null si l'administration ne le propose pas. */
export async function getCategoryPage(slug: string): Promise<CategoryPageData | null> {
  const all = await listPublicActivities();
  const activity = all.find((a) => a.slug === slug);
  if (!activity) return null;
  const query = venueSearchSchema.parse({ category: slug });
  // Même filtre que la recherche : les nombres affichés sont ceux qu'on retrouve au clic
  const [found, rows, used] = await Promise.all([
    searchVenues(query, VENUES_SHOWN),
    db.venue.findMany({
      where: { AND: await searchWhere(query) },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, city: true, images: true,
        reviews: { select: { rating: true } },
        services: { where: { isActive: true }, select: { name: true, priceCents: true, _count: { select: { bookingItems: true } } } },
      },
    }),
    db.venue.groupBy({ by: ["activityId"], where: await publicVenueWhere() }),
  ]);
  const usedIds = new Set(used.map((u) => u.activityId));

  const cities = new Map<string, CategoryPageData["cities"][number]>();
  const services = new Map<string, { name: string; fromCents: number; venues: Set<string>; booked: number }>();
  for (const v of rows) {
    const city = cities.get(v.city) ?? { name: v.city, venueCount: 0, image: null };
    city.venueCount++;
    city.image ??= v.images[1] ?? v.images[0] ?? null;
    cities.set(v.city, city);
    for (const s of v.services) {
      const key = s.name.trim().toLowerCase();
      const known = services.get(key) ?? { name: s.name.trim(), fromCents: s.priceCents, venues: new Set<string>(), booked: 0 };
      known.fromCents = Math.min(known.fromCents, s.priceCents);
      known.venues.add(v.id);
      known.booked += s._count.bookingItems;
      services.set(key, known);
    }
  }
  const reviews = activity.isHealth ? [] : rows.flatMap((v) => v.reviews);
  return {
    activity: { slug: activity.slug, name: activity.name, isHealth: activity.isHealth },
    activities: all.filter((a) => usedIds.has(a.id) || a.id === activity.id).map(({ slug, name, icon }) => ({ slug, name, icon })),
    venues: found.venues,
    stats: { venues: rows.length, cities: cities.size, services: services.size, fromCents: lowestPrice(rows.flatMap((v) => v.services)), rating: averageRating(reviews), reviews: reviews.length },
    cities: [...cities.values()].sort((a, b) => b.venueCount - a.venueCount || a.name.localeCompare(b.name, "fr")),
    services: [...services.values()]
      .sort((a, b) => b.booked - a.booked || b.venues.size - a.venues.size || a.name.localeCompare(b.name, "fr"))
      .slice(0, SERVICES_SHOWN)
      .map((s) => ({ name: s.name, fromCents: s.fromCents, venueCount: s.venues.size })),
  };
}
