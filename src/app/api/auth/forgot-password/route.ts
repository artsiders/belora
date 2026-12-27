import { NextResponse } from "next/server";
import { parseBody, errorResponse } from "@/lib/api-route";
import { forgotPasswordSchema } from "@/lib/validations/auth.schema";
import { requestPasswordReset } from "@/modules/auth/auth.service";

/** Envoie un lien de réinitialisation. Réponse identique que le compte existe ou non. */
export async function POST(request: Request) {
  const parsed = await parseBody(request, forgotPasswordSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await requestPasswordReset(parsed.data.email);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible d'envoyer le lien pour le moment. Réessayez dans quelques instants.", 500);
  }
}
