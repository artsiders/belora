import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { VenueSearchQuery } from "@/lib/validations/venue-search.schema";
import { AvailabilityService } from "@/modules/availability/availability.service";
import { publicVenueWhere, venueIdsWithProducts } from "@/modules/shop/marketplace.service";
import { summarizeVenue, VENUE_SUMMARY_SELECT, type VenueSummary } from "./venue-summary";

export const SEARCH_PAGE_SIZE = 20;
/** Avec une date, il faut consulter l'agenda de chaque salon avant de paginer. */
const MAX_CHECKED_FOR_DATE = 100;

/** Mots-clés des métiers d'origine, pour les salons qui n'ont pas encore déclaré le leur. */
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  hair: ["coiffure", "coiffeur", "hair", "cheveu", "balayage", "coupe"],
  facial: ["visage", "soin", "facial", "kobido", "peau", "gua sha"],
  barber: ["barbier", "barbe", "barber", "rasage"],
  massage: ["massage", "spa", "corps", "relaxant", "huiles"],
  nails: ["ongle", "manucure", "nails", "pieds", "vernis", "semi-permanent"],
  wellness: ["bien-être", "wellness", "spa", "détente"],
};

export interface SearchVenue extends VenueSummary {
  address: string;
  coordinates: { lat: number; lng: number } | null;
  /** Familles de prestations du salon. */
  categories: string[];
  hasShop: boolean;
}

export interface VenueSearchPage {
  venues: SearchVenue[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });

export async function searchWhere({ category, location, q }: VenueSearchQuery): Promise<Prisma.VenueWhereInput[]> {
  const where: Prisma.VenueWhereInput[] = [await publicVenueWhere()];
  if (location) where.push({ OR: [{ city: contains(location) }, { address: contains(location) }, { postalCode: contains(location) }] });
  if (category) {
    // Le métier déclaré fait foi ; les mots-clés ne servent qu'aux salons qui ne l'ont pas encore choisi
    where.push({
      OR: [
        { activity: { is: { slug: category } } },
        { activityId: null, OR: (CATEGORY_KEYWORDS[category] ?? [category]).flatMap((k) => [{ serviceCategories: { some: { name: contains(k) } } }, { tagline: contains(k) }]) },
      ],
    });
  }
  if (q) {
    where.push({
      OR: [
        { name: contains(q) }, { tagline: contains(q) }, { description: contains(q) }, { city: contains(q) },
        { activity: { is: { name: contains(q) } } },
        { healthDetails: { path: ["specialty"], string_contains: q, mode: "insensitive" } },
        { services: { some: { isActive: true, name: contains(q) } } },
      ],
    });
  }
  return where;
}

const SELECT = {
  ...VENUE_SUMMARY_SELECT,
  address: true, postalCode: true, latitude: true, longitude: true,
  serviceCategories: { orderBy: { order: "asc" }, where: { services: { some: { isActive: true } } }, select: { name: true } },
} satisfies Prisma.VenueSelect;

export async function searchVenues(query: VenueSearchQuery, limit = SEARCH_PAGE_SIZE): Promise<VenueSearchPage> {
  const withProducts = await venueIdsWithProducts();
  const where = { AND: [...(await searchWhere(query)), ...(query.shop ? [{ id: { in: [...withProducts] } }] : [])] };
  const { date, page } = query;
  const orderBy: Prisma.VenueOrderByWithRelationInput[] = [{ reviews: { _count: "desc" } }, { createdAt: "asc" }, { id: "asc" }];
  const skip = (page - 1) * limit;
  const toResult = (v: Prisma.VenueGetPayload<{ select: typeof SELECT }>, s: VenueSummary): SearchVenue => ({
    ...s,
    address: `${v.address}, ${v.postalCode} ${v.city}`,
    // 0, 0 : adresse jamais localisée
    coordinates: v.latitude || v.longitude ? { lat: v.latitude, lng: v.longitude } : null,
    categories: v.serviceCategories.map((c) => c.name),
    hasShop: withProducts.has(v.id),
  });

  let venues: SearchVenue[];
  let total: number;
  if (date) {
    const rows = await db.venue.findMany({ where, orderBy, take: MAX_CHECKED_FOR_DATE, select: SELECT });
    const free = await Promise.all(
      rows.map(async (v) => {
        const service = [...v.services].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
        if (!service || !v.onlineBookingEnabled) return null;
        const { slots } = await AvailabilityService.getAvailableSlots({ venueId: v.id, serviceIds: [service.id], date });
        return slots.length > 0 ? { v, time: slots[0].time } : null;
      })
    );
    const matches = free.filter((x) => x !== null);
    total = matches.length;
    venues = await Promise.all(matches.slice(skip, skip + limit).map(async ({ v, time }) => ({ ...toResult(v, await summarizeVenue({ ...v, onlineBookingEnabled: false })), nextSlot: { date, time } })));
  } else {
    const [count, rows] = await Promise.all([db.venue.count({ where }), db.venue.findMany({ where, orderBy, skip, take: limit, select: SELECT })]);
    total = count;
    venues = await Promise.all(rows.map(async (v) => toResult(v, await summarizeVenue(v))));
  }
  return { venues, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}
