import { NextResponse } from "next/server";
import { errorResponse, parseBody } from "@/lib/api-route";
import { resourceSchema } from "@/lib/validations/service.schema";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { removeResource, updateResource } from "@/modules/pro/resources.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const context = await getProVenueContext(request, "SERVICES");
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const body = await parseBody(request, resourceSchema);
  if ("response" in body) return body.response;
  try {
    return NextResponse.json({ resource: await updateResource(context.venueId, (await params).id, body.data) });
  } catch (err) {
    return errorResponse(err, "Impossible de modifier cette cabine ou ce poste.");
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const context = await getProVenueContext(request, "SERVICES");
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    await removeResource(context.venueId, (await params).id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible de retirer cette cabine ou ce poste.");
  }
}
