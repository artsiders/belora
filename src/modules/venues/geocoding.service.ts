import { db } from "@/lib/db";

/** Service public français d'adresses (IGN), gratuit et sans clé. GEOCODING_URL vide = localisation coupée. */
const DEFAULT_URL = "https://data.geopf.fr/geocodage/search";
const TIMEOUT_MS = 4000;
const MIN_SCORE = 0.5;
/** Une réponse au niveau de la ville placerait le salon au mauvais endroit. */
const PRECISE_TYPES = new Set(["housenumber", "street", "locality"]);

export interface PostalAddress {
  address: string;
  postalCode: string;
  city: string;
}

export type GeocodingResult =
  | { status: "found"; latitude: number; longitude: number }
  | { status: "not_found" }
  /** Service coupé ou en panne : à retenter plus tard. */
  | { status: "unavailable" };

interface GeocodingResponse {
  features?: { geometry?: { coordinates?: number[] }; properties?: { score?: number; type?: string; postcode?: string } }[];
}

export function readGeocodingResponse(body: GeocodingResponse, postalCode: string): GeocodingResult {
  const best = body.features?.[0];
  const [longitude, latitude] = best?.geometry?.coordinates ?? [];
  const { score = 0, type = "", postcode } = best?.properties ?? {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { status: "not_found" };
  if (score < MIN_SCORE || !PRECISE_TYPES.has(type) || postcode !== postalCode) return { status: "not_found" };
  return { status: "found", latitude, longitude };
}

export async function geocodeAddress({ address, postalCode, city }: PostalAddress): Promise<GeocodingResult> {
  const base = process.env.GEOCODING_URL ?? DEFAULT_URL;
  if (!base) return { status: "unavailable" };
  try {
    const url = new URL(base);
    url.search = new URLSearchParams({ q: `${address} ${city}`, postcode: postalCode, limit: "1" }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    // 400 : adresse refusée par le service, la redemander ne changerait rien
    if (res.status === 400) return { status: "not_found" };
    if (!res.ok) {
      console.warn(`Localisation indisponible : réponse ${res.status}`);
      return { status: "unavailable" };
    }
    return readGeocodingResponse(await res.json(), postalCode);
  } catch (err) {
    console.warn("Localisation indisponible :", err instanceof Error ? err.message : err);
    return { status: "unavailable" };
  }
}

/** À enregistrer avec une nouvelle adresse : l'ancienne position ne vaut plus rien. */
export const UNLOCATED = { latitude: 0, longitude: 0, geocodedAt: null } as const;

const isUnlocated = (v: { latitude: number; longitude: number }) => v.latitude === 0 && v.longitude === 0;

export type MapStatus = "LOCATED" | "NOT_FOUND" | "PENDING";
export const mapStatus = (v: { latitude: number; longitude: number; geocodedAt: Date | null }): MapStatus =>
  !isUnlocated(v) ? "LOCATED" : v.geocodedAt ? "NOT_FOUND" : "PENDING";

/** Place un salon sur la carte. Ne lève jamais d'erreur : une inscription ne doit pas échouer pour ça. */
export async function locateVenue(venueId: string): Promise<GeocodingResult["status"]> {
  try {
    const venue = await db.venue.findUnique({ where: { id: venueId }, select: { address: true, postalCode: true, city: true } });
    if (!venue?.address) return "not_found";
    const result = await geocodeAddress(venue);
    if (result.status === "unavailable") return "unavailable";
    const position = result.status === "found" ? { latitude: result.latitude, longitude: result.longitude } : {};
    // L'adresse a pu changer pendant la recherche : on n'écrit que si c'est toujours la même
    await db.venue.updateMany({ where: { id: venueId, ...venue }, data: { ...position, geocodedAt: new Date() } });
    return result.status;
  } catch (err) {
    console.error("locateVenue error:", err);
    return "unavailable";
  }
}

/** Reprend les salons qu'une panne du service a laissés sans position (tâche horaire). */
export async function locatePendingVenues(limit = 20): Promise<number> {
  const venues = await db.venue.findMany({
    where: { latitude: 0, longitude: 0, geocodedAt: null, address: { not: "" } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let located = 0;
  for (const { id } of venues) {
    const status = await locateVenue(id);
    if (status === "unavailable") break;
    if (status === "found") located++;
  }
  return located;
}
