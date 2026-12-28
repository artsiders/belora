import { NextResponse } from "next/server";
import { hasAccess } from "@/modules/pro/access";
import { getProVenueContext, getProStaffMembers } from "@/modules/pro/pro-agenda.service";

export async function GET(request: Request) {
  try {
    const venueContext = await getProVenueContext(request);
    if ("error" in venueContext) {
      return NextResponse.json({ error: venueContext.error }, { status: venueContext.status });
    }

    const staff = await getProStaffMembers(venueContext.venueId);
    const { access } = venueContext;
    const seesTeam = hasAccess(access, ["TEAM_AGENDA", "CHECKOUT", "SERVICES", "TEAM_HOURS"]);
    return NextResponse.json({ staff: seesTeam ? staff : staff.filter((s) => s.id === access.staffId) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors de la récupération des collaborateurs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
