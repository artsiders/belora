import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { errorResponse, jsonError } from "@/lib/api-route";
import { sendEmailVerification } from "@/modules/auth/auth.service";

/** Renvoie le lien de confirmation à l'utilisateur connecté. */
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) return jsonError("Connectez-vous pour continuer.", 401);
  try {
    const result = await sendEmailVerification(session.user.id, { enforceRateLimit: true });
    if (!result.success) return jsonError("Impossible d'envoyer l'e-mail pour le moment.", 502);
    return NextResponse.json({ success: true, alreadyVerified: "alreadyVerified" in result });
  } catch (err) {
    return errorResponse(err, "Impossible d'envoyer l'e-mail pour le moment.", 500);
  }
}
