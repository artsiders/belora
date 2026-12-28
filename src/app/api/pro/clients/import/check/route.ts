import { NextResponse } from "next/server";
import { jsonError, parseBody } from "@/lib/api-route";
import { clientImportCheckSchema } from "@/lib/validations/client-import.schema";
import { checkClientImport } from "@/modules/pro/client-import/client-import.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";

export async function POST(request: Request) {
  const ctx = await getProVenueContext(request, "CLIENTS");
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  const body = await parseBody(request, clientImportCheckSchema);
  if ("response" in body) return body.response;
  try {
    return NextResponse.json(await checkClientImport(ctx.venueId, body.data.records));
  } catch (err) {
    console.error("Import de clients", err);
    return jsonError("Impossible de vérifier ce fichier.", 500);
  }
}
