import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";

/** Salon courant, si la personne connectée en est le gérant. */
export async function getOwnedVenue(request: Request, refusal: string) {
  const venue = await getProVenueContext(request);
  if ("error" in venue) return { error: venue.error, status: venue.status };
  const [session, row] = await Promise.all([
    auth(),
    db.venue.findUnique({ where: { id: venue.venueId }, select: { id: true, name: true, ownerId: true, stripeAccountId: true, owner: { select: { email: true } } } }),
  ]);
  if (!row || !session?.user?.id || row.ownerId !== session.user.id) return { error: refusal, status: 403 };
  return { venue: row };
}
