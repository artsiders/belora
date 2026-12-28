import { readHealthDetails } from "@/modules/health/health";
import type { Prisma } from "@prisma/client";
import { AvailabilityService } from "@/modules/availability/availability.service";

const DAYS_AHEAD = 7;

export interface NextSlot {
  date: string;
  time: string;
}

/** Ce qu'une carte de salon affiche, sur l'accueil comme dans la recherche. */
export interface VenueSummary {
  id: string;
  slug: string;
  name: string;
  city: string;
  activity: string | null;
  isHealth: boolean;
  image: string | null;
  /** null : aucun avis. */
  rating: number | null;
  reviewCount: number;
  fromCents: number | null;
  nextSlot: NextSlot | null;
}

export const VENUE_SUMMARY_SELECT = {
  id: true, slug: true, name: true, city: true, images: true, timezone: true, onlineBookingEnabled: true,
  activity: { select: { name: true, isHealth: true } },
  healthDetails: true,
  reviews: { select: { rating: true } },
  services: { where: { isActive: true }, select: { id: true, priceCents: true, durationMinutes: true } },
} satisfies Prisma.VenueSelect;

type SummaryRow = Prisma.VenueGetPayload<{ select: typeof VENUE_SUMMARY_SELECT }>;

export const averageRating = (reviews: { rating: number }[]) => (reviews.length ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length : null);
export const lowestPrice = (services: { priceCents: number }[]) => (services.length ? Math.min(...services.map((s) => s.priceCents)) : null);

/** Premier créneau libre de la semaine, pour la prestation la plus courte. */
export async function findNextSlot(venue: Pick<SummaryRow, "id" | "timezone" | "onlineBookingEnabled"> & { services: { id: string; durationMinutes: number }[] }, now = new Date()): Promise<NextSlot | null> {
  const shortest = [...venue.services].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
  if (!shortest || !venue.onlineBookingEnabled) return null;
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: venue.timezone }).format(new Date(now.getTime() + i * 24 * 3_600_000));
    const { slots } = await AvailabilityService.getAvailableSlots({ venueId: venue.id, serviceIds: [shortest.id], date });
    if (slots.length > 0) return { date, time: slots[0].time };
  }
  return null;
}

export async function summarizeVenue(v: SummaryRow, now = new Date()): Promise<VenueSummary> {
  // Pas d'avis public sur un professionnel de santé
  const reviews = v.activity?.isHealth ? [] : v.reviews;
  // « Dermatologie » situe mieux que « Médecin »
  const specialty = v.activity?.isHealth && readHealthDetails(v.healthDetails).specialty;
  return {
    id: v.id, slug: v.slug, name: v.name, city: v.city, activity: specialty || (v.activity?.name ?? null), isHealth: v.activity?.isHealth ?? false, image: v.images[0] ?? null,
    rating: averageRating(reviews), reviewCount: reviews.length, fromCents: lowestPrice(v.services), nextSlot: await findNextSlot(v, now),
  };
}
