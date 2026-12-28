import { db } from "@/lib/db";

/** Cabinet de santé ? Aucune note libre ni fiche technique n'y est conservée. */
export async function isHealthVenue(venueId: string): Promise<boolean> {
  return (await db.venue.count({ where: { id: venueId, activity: { is: { isHealth: true } } } })) > 0;
}
