import { NextResponse } from "next/server";
import { errorResponse, parseBody } from "@/lib/api-route";
import { resourceSchema } from "@/lib/validations/service.schema";
import { createResource } from "@/modules/pro/resources.service";
import { getProVenueContext, getProResources } from "@/modules/pro/pro-agenda.service";

export async function GET(request: Request) {
  try {
    const venueContext = await getProVenueContext(request);
    if ("error" in venueContext) {
      return NextResponse.json({ error: venueContext.error }, { status: venueContext.status });
    }

    const resources = await getProResources(venueContext.venueId);
    return NextResponse.json({ resources });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors de la récupération des ressources.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const context = await getProVenueContext(request, "SERVICES");
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const body = await parseBody(request, resourceSchema);
  if ("response" in body) return body.response;
  try {
    return NextResponse.json({ resource: await createResource(context.venueId, body.data) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Impossible d'ajouter cette cabine ou ce poste.");
  }
}
