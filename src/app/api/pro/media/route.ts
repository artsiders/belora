import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-route";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";
import { saveImage } from "@/modules/media/media.service";
import { MAX_IMAGE_BYTES } from "@/modules/media/limits";
import { shopErrorResponse } from "@/modules/shop/http";

export async function POST(request: Request) {
  const ctx = await getProVenueContext(request, ["SHOP", "SETTINGS"]);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  // Refus avant de lire le corps ; la marge couvre l'enveloppe du formulaire
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 100_000) {
    return jsonError("Image trop lourde : 5 Mo maximum.", 413);
  }
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return jsonError("Aucune image reçue.", 400);
  try {
    return NextResponse.json({ image: await saveImage(ctx.venueId, file) }, { status: 201 });
  } catch (err) {
    return shopErrorResponse(err, "Impossible d'enregistrer cette image.");
  }
}
