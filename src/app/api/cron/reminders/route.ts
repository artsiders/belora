import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { BookingStatus } from "@prisma/client";
import { formatInZone, sendBookingReminderEmail } from "@/lib/email";
import { sendBookingReminderSms } from "@/lib/sms";
import { processOrderDeadlines } from "@/modules/shop/orders.service";
import { releaseUnpaidBookings } from "@/modules/booking/payment.service";
import { advanceSimulatedSubscriptions } from "@/modules/billing/subscription.service";
import { sendTrialNotices } from "@/modules/billing/trial-notice.service";
import { locatePendingVenues } from "@/modules/venues/geocoding.service";
import { pruneUnusedImages } from "@/modules/media/media.service";

/** Fenêtre d'envoi : rendez-vous qui commencent entre 3 h et 24 h à partir de maintenant. */
const WINDOW_MIN_HOURS = 3;
const WINDOW_MAX_HOURS = 24;

/**
 * Rappels J-1 (e-mail + SMS). Appelé toutes les heures par le cron du serveur.
 * Chaque réservation n'est rappelée qu'une seule fois (reminderSentAt).
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Tâche planifiée non configurée." }, { status: 503 });
  }
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (token !== secret) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 401 });
  }

  try {
    const now = Date.now();
    const bookings = await db.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        reminderSentAt: null,
        items: {
          some: {
            startTime: {
              gte: new Date(now + WINDOW_MIN_HOURS * 3_600_000),
              lte: new Date(now + WINDOW_MAX_HOURS * 3_600_000),
            },
          },
        },
      },
      include: {
        venue: true,
        items: { include: { staff: true }, orderBy: { startTime: "asc" } },
      },
    });

    const results = [];
    for (const booking of bookings) {
      const first = booking.items[0];
      if (!first) continue;
      const { day, time } = formatInZone(new Date(first.startTime), booking.venue.timezone);

      const email = await sendBookingReminderEmail(booking.id);
      const sms = await sendBookingReminderSms({
        recipientPhone: booking.clientPhone,
        venueName: booking.venue.name,
        staffName: first.staff?.name || null,
        dateText: `le ${day}`,
        timeText: time,
        address: `${booking.venue.address}, ${booking.venue.city}`,
      });

      // Marqué envoyé dès qu'un canal a fonctionné, pour ne jamais relancer le client en boucle.
      if (email.success || (sms.success && !sms.isMock)) {
        await db.booking.update({ where: { id: booking.id }, data: { reminderSentAt: new Date() } });
      }
      results.push({ reference: booking.reference, emailSent: email.success, smsSent: sms.success });
    }

    // Boutique : rappels de retrait, commandes expirées, images inutilisées
    const shop = await processOrderDeadlines();
    const prunedImages = await pruneUnusedImages();
    const locatedVenues = await locatePendingVenues();
    const unpaidReleased = await releaseUnpaidBookings();
    await advanceSimulatedSubscriptions();
    const trialNotices = await sendTrialNotices();

    return NextResponse.json({ success: true, shop: { ...shop, prunedImages }, locatedVenues, trialNotices, unpaidReleased, processedCount: results.length, reminders: results });
  } catch (err) {
    console.error("Cron reminders error:", err);
    return NextResponse.json({ error: "Erreur lors du traitement des rappels." }, { status: 500 });
  }
}
