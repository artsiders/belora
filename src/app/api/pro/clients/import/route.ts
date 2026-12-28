import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { clientImportSchema } from "@/lib/validations/client-import.schema";
import { importClients } from "@/modules/pro/client-import/client-import.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";

export async function POST(request: Request) {
  const ctx = await getProVenueContext(request, "CLIENTS");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const body = await parseBody(request, clientImportSchema);
  if ("response" in body) return body.response;
  try {
    return NextResponse.json(await importClients(ctx.venueId, body.data), { status: 201 });
  } catch (err) {
    console.error("Import de clients", err);
    return jsonError("L'import n'a pas abouti. Aucun client n'a été ajouté.", 500);
  }
}
