import { NextResponse } from "next/server";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import {
  updateProService,
  deleteProService,
} from "@/modules/pro/settings.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const venueContext = await getProVenueContext(request, "SERVICES");
    if ("error" in venueContext) {
      return NextResponse.json(
        { error: venueContext.error },
        { status: venueContext.status }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const service = await updateProService(venueContext.venueId, id, body);
    return NextResponse.json({ service });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de la mise à jour de la prestation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const venueContext = await getProVenueContext(request, "SERVICES");
    if ("error" in venueContext) {
      return NextResponse.json(
        { error: venueContext.error },
        { status: venueContext.status }
      );
    }

    const { id } = await params;
    const result = await deleteProService(venueContext.venueId, id);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de la suppression de la prestation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
