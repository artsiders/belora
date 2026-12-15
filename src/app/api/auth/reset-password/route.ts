import { NextResponse } from "next/server";
import { parseBody, errorResponse, jsonError } from "@/lib/api-route";
import { resetPasswordSchema } from "@/lib/validations/auth.schema";
import { describePasswordToken, resetPasswordWithToken } from "@/modules/auth/auth.service";

/** Vérifie un lien avant d'afficher le formulaire (sans le consommer). */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return jsonError("Lien invalide.", 400);
  const info = await describePasswordToken(token);
  if (!info) return jsonError("Ce lien est invalide ou a expiré. Faites une nouvelle demande.", 410);
  return NextResponse.json(info);
}

export async function POST(request: Request) {
  const parsed = await parseBody(request, resetPasswordSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const result = await resetPasswordWithToken(parsed.data.token, parsed.data.password);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return errorResponse(err, "Impossible de modifier le mot de passe.", 500);
  }
}
