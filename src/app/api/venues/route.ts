import { NextResponse } from "next/server";
import { venueSearchSchema } from "@/lib/validations/venue-search.schema";
import { SEARCH_PAGE_SIZE, searchVenues } from "@/modules/venues/venue-search.service";

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  try {
    // `city` : ancien nom du filtre de lieu
    const query = venueSearchSchema.parse({ ...params, location: params.location || params.city });
    const limit = Math.min(50, Math.max(1, Number.parseInt(params.limit ?? "", 10) || SEARCH_PAGE_SIZE));
    return NextResponse.json(await searchVenues(query, limit), {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (err) {
    console.error("GET /api/venues error:", err);
    return NextResponse.json({ error: "Impossible de récupérer la liste des établissements." }, { status: 500 });
  }
}
