import { NextResponse } from "next/server";
import { parseBody, errorResponse } from "@/lib/api-route";
import { verifyEmailSchema } from "@/lib/validations/auth.schema";
import { verifyEmail } from "@/modules/auth/auth.service";

export async function POST(request: Request) {
  const parsed = await parseBody(request, verifyEmailSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const result = await verifyEmail(parsed.data.token);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return errorResponse(err, "Impossible de confirmer l'adresse e-mail.", 500);
  }
}
