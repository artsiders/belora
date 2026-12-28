import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, jsonError, parseBody } from "@/lib/api-route";
import { getProNotifications, markNotificationsSeen } from "@/modules/pro/notifications.service";
import { getProVenueContext } from "@/modules/pro/pro-agenda.service";

const seenSchema = z.object({ seenAt: z.iso.datetime() });

export async function GET(request: Request) {
  const ctx = await getProVenueContext(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  try {
    return NextResponse.json(await getProNotifications(ctx.venueId, ctx.userId, ctx.access));
  } catch (err) {
    console.error("Notifications du salon :", err);
    return jsonError("Impossible de charger les notifications.", 500);
  }
}

/** Marque les notifications comme vues. */
export async function PATCH(request: Request) {
  const ctx = await getProVenueContext(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  if (!ctx.userId) return jsonError("Non autorisé.", 401);
  const body = await parseBody(request, seenSchema);
  if ("response" in body) return body.response;
  try {
    await markNotificationsSeen(ctx.venueId, ctx.userId, new Date(body.data.seenAt));
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible d'enregistrer la lecture des notifications.", 500);
  }
}
