import type { VenueStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { CompleteVenueInput } from "@/lib/validations/onboarding.schema";
import { UNLOCATED, locateVenue } from "@/modules/venues/geocoding.service";
import { resolveSelectedActivity } from "@/modules/activities/activity.service";

export class OnboardingError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Inscription courte non terminée. L'adresse vide la distingue d'un salon dépublié par l'administration. */
export const isIncompleteVenue = (venue: { status: VenueStatus; address: string }) => venue.status === "DRAFT" && !venue.address;

export const publicationStatus = (activity: { requiresApproval: boolean } | null): VenueStatus => (activity?.requiresApproval ? "PENDING_VALIDATION" : "PUBLISHED");

/** Complète le salon et son gérant, puis met la fiche en ligne (ou en attente de vérification selon le métier). */
export async function completeVenueProfile(venueId: string, userId: string | undefined, input: CompleteVenueInput): Promise<{ status: VenueStatus }> {
  const venue = await db.venue.findUnique({ where: { id: venueId } });
  if (!venue) throw new OnboardingError("Établissement introuvable.", 404);
  if (userId && venue.ownerId !== userId) throw new OnboardingError("Seul le gérant peut compléter la fiche du salon.", 403);
  if (!isIncompleteVenue(venue)) throw new OnboardingError("La fiche de ce salon est déjà complète.", 409);
  const activity = await resolveSelectedActivity(input.activityId);
  const status = publicationStatus(activity);
  const { firstName, lastName, phone, address, postalCode, city } = input;

  await db.$transaction([
    db.venue.update({ where: { id: venueId }, data: { activityId: activity?.id, phone, address, postalCode, city, status, ...UNLOCATED } }),
    db.user.update({ where: { id: venue.ownerId }, data: { firstName, lastName, phone } }),
    db.staffMember.updateMany({ where: { venueId, userId: venue.ownerId }, data: { name: `${firstName} ${lastName}` } }),
  ]);
  await locateVenue(venueId);
  return { status };
}
