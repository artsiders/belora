import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, parseBody } from "@/lib/api-route";
import { abandonPayment, getPaymentPage, startPayment } from "@/modules/booking/payment.service";

interface RouteProps {
  params: Promise<{ token: string }>;
}

const paymentSchema = z.object({ outcome: z.enum(["accepted", "refused"]).optional() });

/** Le lien personnel tient lieu d'accès : pas besoin de compte pour payer. */
export async function GET(_request: Request, { params }: RouteProps) {
  try {
    return NextResponse.json({ payment: await getPaymentPage((await params).token) });
  } catch (err) {
    return errorResponse(err, "Impossible de charger ce paiement.", 500);
  }
}

export async function POST(request: Request, { params }: RouteProps) {
  try {
    const parsed = await parseBody(request, paymentSchema);
    if ("response" in parsed) return parsed.response;
    return NextResponse.json(await startPayment((await params).token, parsed.data.outcome));
  } catch (err) {
    return errorResponse(err, "Le paiement n'a pas pu être lancé. Rien n'a été débité : veuillez réessayer.", 500);
  }
}

export async function DELETE(_request: Request, { params }: RouteProps) {
  try {
    await abandonPayment((await params).token);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Impossible d'annuler ce rendez-vous. Veuillez réessayer.", 500);
  }
}
