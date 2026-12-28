import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { listFormerStaff } from "@/modules/pro/team.service";
import { PlanLimitError } from "@/modules/billing/subscription.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import {
  getTeamSettings,
  createStaffMember,
} from "@/modules/pro/settings.service";
import { createStaffMemberSchema } from "@/lib/validations/settings.schema";

export async function GET(request: Request) {
  try {
    const venueContext = await getProVenueContext(request, "TEAM_HOURS");
    if ("error" in venueContext) {
      return NextResponse.json(
        { error: venueContext.error },
        { status: venueContext.status }
      );
    }

    const { venueId, userId } = venueContext;
    const [team, former, venue] = await Promise.all([
      getTeamSettings(venueId),
      listFormerStaff(venueId),
      db.venue.findUnique({ where: { id: venueId }, select: { ownerId: true } }),
    ]);
    // Seul le gérant retire ou réintègre quelqu'un
    return NextResponse.json({ team, former, canManage: Boolean(userId) && venue?.ownerId === userId });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de la récupération des paramètres de l'équipe.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const venueContext = await getProVenueContext(request, "MANAGER");
    if ("error" in venueContext) {
      return NextResponse.json(
        { error: venueContext.error },
        { status: venueContext.status }
      );
    }

    const body = await request.json();
    const parsed = createStaffMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données invalides" },
        { status: 400 }
      );
    }

    const staffMember = await createStaffMember(
      venueContext.venueId,
      parsed.data
    );
    return NextResponse.json({ staffMember }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof PlanLimitError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de l'ajout du collaborateur.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
