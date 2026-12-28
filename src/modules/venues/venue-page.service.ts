import { db } from "@/lib/db";
import { readHealthDetails, type HealthDetails } from "@/modules/health/health";
import { formatOpeningHours } from "@/lib/utils/opening-hours";
import { publicVenueWhere } from "@/modules/shop/marketplace.service";
import { averageRating, findNextSlot, lowestPrice, type NextSlot } from "./venue-summary";

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MAX_REVIEWS = 30;

export interface VenuePage {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  activity: { slug: string; name: string } | null;
  isHealth: boolean;
  /** Fiche du cabinet ; null hors santé. */
  health: HealthDetails | null;
  address: string;
  city: string;
  phone: string | null;
  website: string | null;
  images: string[];
  onlineBookingEnabled: boolean;
  cancellationDelayHours: number;
  rating: number | null;
  reviewCount: number;
  fromCents: number | null;
  nextSlot: NextSlot | null;
  categories: { id: string; name: string; services: { id: string; name: string; description: string | null; durationMinutes: number; priceCents: number }[] }[];
  staff: { id: string; name: string; role: string; avatarUrl: string | null }[];
  reviews: { id: string; author: string; rating: number; comment: string | null; reply: string | null; createdAt: Date }[];
  hours: { dayOfWeek: number; day: string; label: string }[];
  closures: { startDate: Date; endDate: Date; label: string | null }[];
}

/** Fiche publique : uniquement ce que le salon a réellement renseigné. */
export async function getVenuePage(slug: string, now = new Date()): Promise<VenuePage | null> {
  const v = await db.venue.findFirst({
    where: { AND: [{ slug: slug.toLowerCase().trim() }, await publicVenueWhere()] },
    include: {
      activity: { select: { slug: true, name: true, isHealth: true } },
      openingHours: true,
      closures: { where: { endDate: { gte: new Date(now.toISOString().slice(0, 10)) } }, orderBy: { startDate: "asc" }, take: 5 },
      serviceCategories: { orderBy: { order: "asc" }, include: { services: { where: { isActive: true }, orderBy: { order: "asc" } } } },
      staff: { where: { isActive: true }, select: { id: true, name: true, role: true, avatarUrl: true } },
      reviews: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!v) return null;
  const categories = v.serviceCategories.filter((c) => c.services.length > 0);
  const services = categories.flatMap((c) => c.services);
  const isHealth = v.activity?.isHealth ?? false;
  const reviews = isHealth ? [] : v.reviews;
  return {
    isHealth, health: isHealth ? readHealthDetails(v.healthDetails) : null,
    id: v.id, slug: v.slug, name: v.name, tagline: v.tagline, description: v.description, activity: v.activity,
    address: `${v.address}, ${v.postalCode} ${v.city}`, city: v.city, phone: v.phone, website: v.website, images: v.images,
    onlineBookingEnabled: v.onlineBookingEnabled, cancellationDelayHours: v.cancellationDelayHours,
    rating: averageRating(reviews), reviewCount: reviews.length, fromCents: lowestPrice(services),
    nextSlot: await findNextSlot({ ...v, services }, now),
    categories: categories.map((c) => ({
      id: c.id, name: c.name,
      services: c.services.map((s) => ({ id: s.id, name: s.name, description: s.description, durationMinutes: s.durationMinutes, priceCents: s.priceCents })),
    })),
    staff: v.staff,
    reviews: reviews.slice(0, MAX_REVIEWS).map((r) => ({ id: r.id, author: r.authorName, rating: r.rating, comment: r.comment, reply: r.reply, createdAt: r.createdAt })),
    // Semaine française : du lundi au dimanche
    hours: [...v.openingHours].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7)).map((h) => ({ dayOfWeek: h.dayOfWeek, day: DAYS[h.dayOfWeek], label: formatOpeningHours(h) })),
    closures: v.closures.map(({ startDate, endDate, label }) => ({ startDate, endDate, label })),
  };
}
