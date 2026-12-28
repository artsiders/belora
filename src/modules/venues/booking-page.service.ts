import { db } from "@/lib/db";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import type { PaymentPolicy } from "@/modules/booking/booking-policy";
import { resolvePaymentMode, venuePaymentPolicy } from "@/modules/booking/online-payment";
import { mediaUrl } from "@/modules/media/limits";
import { publicVenueWhere } from "@/modules/shop/marketplace.service";
import { averageRating, findNextSlot } from "./venue-summary";

export interface BookableService {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  depositRequired: boolean;
  depositCents: number;
  /** Personnes habilitées ; vide = toute l'équipe. */
  staffIds: string[];
}

export interface BookingVenue {
  id: string;
  slug: string;
  name: string;
  address: string;
  phone: string | null;
  timezone: string;
  image: string | null;
  rating: number | null;
  reviewCount: number;
  onlineBookingEnabled: boolean;
  allowStaffChoice: boolean;
  maxAdvanceDays: number;
  cancellationDelayHours: number;
  /** Ce qui se paie en ligne à la réservation ; mode NONE = tout au salon. */
  payment: PaymentPolicy;
  /** Champ libre du client, selon le métier. */
  clientNotes: boolean;
  /** Cabinet de santé : première visite ou suivi, pour soi ou un proche. */
  isHealth: boolean;
  /** Premier jour avec un créneau libre, présélectionné. */
  nextDate: string | null;
  services: BookableService[];
  staff: { id: string; name: string; role: string; avatarUrl: string | null }[];
}

/** Tout ce dont le tunnel a besoin ; null si le salon n'est pas visible du public. */
export async function getBookingVenue(slug: string): Promise<BookingVenue | null> {
  const v = await db.venue.findFirst({
    where: { AND: [{ slug: slug.toLowerCase().trim() }, await publicVenueWhere()] },
    include: {
      activity: { select: { clientNotes: true, isHealth: true } },
      reviews: { select: { rating: true } },
      serviceCategories: { orderBy: { order: "asc" }, include: { services: { where: { isActive: true }, orderBy: { order: "asc" }, include: { staff: { select: { id: true } } } } } },
      staff: { where: { isActive: true }, select: { id: true, name: true, role: true, avatarUrl: true } },
    },
  });
  if (!v) return null;
  const isHealth = v.activity?.isHealth ?? false;
  const reviews = isHealth ? [] : v.reviews;
  const services = v.serviceCategories.flatMap((c) => c.services);
  return {
    id: v.id, slug: v.slug, name: v.name, address: `${v.address}, ${v.postalCode} ${v.city}`, phone: v.phone, timezone: v.timezone,
    image: v.images[0] ? mediaUrl(v.images[0]) : null, rating: averageRating(reviews), reviewCount: reviews.length,
    onlineBookingEnabled: v.onlineBookingEnabled, allowStaffChoice: v.allowStaffChoice, maxAdvanceDays: v.maxBookingAdvanceDays,
    cancellationDelayHours: v.cancellationDelayHours, payment: venuePaymentPolicy(v, resolvePaymentMode(await getPlatformSettings())), clientNotes: v.activity?.clientNotes ?? true, isHealth,
    nextDate: (await findNextSlot({ ...v, services }))?.date ?? null,
    services: services.map((s) => ({ id: s.id, name: s.name, durationMinutes: s.durationMinutes, priceCents: s.priceCents, depositRequired: s.depositRequired, depositCents: s.depositCents, staffIds: s.staff.map((x) => x.id) })),
    staff: v.staff,
  };
}
