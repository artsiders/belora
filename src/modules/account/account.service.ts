import { mediaUrl } from "@/modules/media/limits";
import { euros as formatEuros } from "@/modules/shop/format";
import { paidOnlineCents } from "@/modules/booking/online-payment";
import { db } from "@/lib/db";
import { visitTypeLabel } from "@/modules/health/health";
import { onBookingCancelled } from "@/modules/shop/orders.service";
import { auth } from "@/lib/auth";
import { BookingStatus, PaymentStatus, Role } from "@prisma/client";
import { refundBookingPayment, releaseBooking } from "@/modules/booking/payment.service";
import { isTestIdentityFallbackAllowed } from "@/lib/test-identity";
import { sendCancellationEmails } from "@/lib/email";
import {
  CreateReviewInput,
  UpdateCustomerProfileInput,
} from "@/lib/validations/account.schema";

export interface AccountUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  createdAt: Date;
}

export type AccountUserContextResult =
  | { user: AccountUser }
  | { error: string; status: number };

/**
 * Récupère le contexte utilisateur pour l'espace compte client.
 * Priorise la session NextAuth v5, avec fallback sur les query params (pour tests / dev).
 */
export async function getAccountUserContext(
  request: Request
): Promise<AccountUserContextResult> {
  let session = null;
  try {
    session = await auth();
  } catch {
    session = null;
  }

  if (session?.user?.id) {
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });
    if (user) {
      return {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
        },
      };
    }
  }

  // Fallback réservé aux tests d'intégration (Vitest) : jamais en dev ni en production
  const searchParams = isTestIdentityFallbackAllowed()
    ? new URL(request.url).searchParams
    : new URLSearchParams();
  const paramUserId = searchParams.get("userId");
  const paramEmail = searchParams.get("email");

  if (paramUserId || paramEmail) {
    const user = await db.user.findFirst({
      where: {
        OR: [
          ...(paramUserId ? [{ id: paramUserId }] : []),
          ...(paramEmail ? [{ email: paramEmail }] : []),
        ],
      },
    });

    if (user) {
      return {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
        },
      };
    }
  }

  return { error: "Non authentifié. Veuillez vous connecter.", status: 401 };
}

export interface FormattedAccountBooking {
  id: string;
  reference: string;
  venueName: string;
  venueSlug: string;
  venueImage: string | null;
  serviceName: string;
  artisanName: string;
  date: string;
  time: string;
  rawDate: string;
  price: number;
  depositAmount: number;
  totalPriceCents: number;
  depositCents: number;
  remainingCents: number;
  status: "confirmed" | "completed" | "cancelled" | "pending_payment";
  /** Paiement encore attendu : page où le terminer, somme et heure limite. */
  payment: { url: string; amountCents: number; expiresAt: string } | null;
  paymentStatus: PaymentStatus;
  address: string;
  cancellationDelayHours: number;
  isEligibleForRefund: boolean;
  hasReview: boolean;
  /** Cabinet de santé : pas d'avis, vocabulaire adapté. */
  isHealth: boolean;
  visitType?: string;
  patientName: string | null;
  review?: {
    id: string;
    rating: number;
    comment: string;
    isVerified: boolean;
    reply?: string | null;
  } | null;
}

export interface CustomerBookingsResult {
  upcoming: FormattedAccountBooking[];
  past: FormattedAccountBooking[];
  counts: {
    upcoming: number;
    past: number;
    total: number;
  };
}

/**
 * Récupère l'ensemble des réservations d'un client (à venir et passées).
 */
export async function getCustomerBookings(
  user: AccountUser
): Promise<CustomerBookingsResult> {
  const bookings = await db.booking.findMany({
    where: {
      OR: [
        { customer: { userId: user.id } },
        { clientEmail: user.email },
        ...(user.phone ? [{ clientPhone: user.phone }] : []),
      ],
    },
    include: {
      venue: { include: { activity: { select: { isHealth: true } } } },
      items: {
        include: {
          service: true,
          staff: true,
        },
      },
      review: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  const upcoming: FormattedAccountBooking[] = [];
  const past: FormattedAccountBooking[] = [];

  for (const b of bookings) {
    const primaryItem = b.items[0];
    const startTime = primaryItem?.startTime || b.createdAt;

    // Calcul du délai restant avant la prestation pour la politique d'annulation
    const hoursBefore =
      (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    const delayAllowed = b.venue.cancellationDelayHours ?? 24;
    const isEligibleForRefund =
      b.status === BookingStatus.PENDING_PAYMENT || (b.status === BookingStatus.CONFIRMED && hoursBefore >= delayAllowed);

    const dateFormatted = startTime.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    });

    const timeFormatted = startTime
      .toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Paris",
      })
      .replace(":", "h");

    // Jamais payé dans le délai : ce n'est pas un rendez-vous, il ne figure nulle part
    if (b.paymentStatus === "FAILED") continue;
    const awaitsPayment = b.status === BookingStatus.PENDING_PAYMENT && b.paymentToken !== null && b.paymentExpiresAt !== null && b.paymentExpiresAt > now;
    if (b.status === BookingStatus.PENDING_PAYMENT && !awaitsPayment) continue;

    const formatted: FormattedAccountBooking = {
      id: b.id,
      reference: b.reference,
      venueName: b.venue.name,
      venueSlug: b.venue.slug,
      venueImage: b.venue.images[0] ? mediaUrl(b.venue.images[0]) : null,
      serviceName: primaryItem?.service.name || "Prestation",
      artisanName: primaryItem?.staff.name || "l'équipe",
      date: dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1),
      time: timeFormatted,
      rawDate: startTime.toISOString(),
      price: b.totalPriceCents / 100,
      depositAmount: paidOnlineCents(b) / 100,
      totalPriceCents: b.totalPriceCents,
      depositCents: paidOnlineCents(b),
      remainingCents: b.remainingCents,
      status: b.status.toLowerCase() as FormattedAccountBooking["status"],
      payment: awaitsPayment ? { url: `/pay/${b.paymentToken}`, amountCents: b.depositCents, expiresAt: b.paymentExpiresAt!.toISOString() } : null,
      paymentStatus: b.paymentStatus,
      address: `${b.venue.address}, ${b.venue.postalCode} ${b.venue.city}`,
      cancellationDelayHours: delayAllowed,
      isEligibleForRefund,
      hasReview: Boolean(b.review),
      isHealth: b.venue.activity?.isHealth ?? false,
      visitType: visitTypeLabel(b.visitType),
      patientName: b.patientName,
      review: b.review && !b.venue.activity?.isHealth
        ? {
            id: b.review.id,
            rating: b.review.rating,
            comment: b.review.comment,
            isVerified: b.review.isVerified,
            reply: b.review.reply,
          }
        : null,
    };

    if (
      (b.status === BookingStatus.CONFIRMED || awaitsPayment) &&
      startTime.getTime() >= now.getTime()
    ) {
      upcoming.push(formatted);
    } else {
      past.push(formatted);
    }
  }

  // Tri des rdv à venir : les plus proches chronologiquement en premier
  upcoming.sort(
    (a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime()
  );

  // Tri de l'historique : les plus récents en premier
  past.sort(
    (a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime()
  );

  return {
    upcoming,
    past,
    counts: {
      upcoming: upcoming.length,
      past: past.length,
      total: bookings.length,
    },
  };
}

export interface CancelBookingResult {
  success: boolean;
  bookingId: string;
  isRefunded: boolean;
  refundAmountEuros: number;
  message: string;
}

/**
 * Annule une réservation par le client en appliquant la politique du salon.
 */
export async function cancelBookingByCustomer(
  bookingId: string,
  user: AccountUser,
  reason?: string
): Promise<CancelBookingResult> {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      venue: { include: { activity: { select: { isHealth: true } } } },
      items: true,
      customer: true,
    },
  });

  if (!booking) {
    throw new Error("Réservation introuvable.");
  }

  // Vérification des droits du client sur cette réservation
  const isOwner =
    booking.customer?.userId === user.id ||
    booking.clientEmail === user.email ||
    (user.phone && booking.clientPhone === user.phone);

  if (!isOwner && user.role !== Role.ADMIN) {
    throw new Error("Vous n'êtes pas autorisé à annuler cette réservation.");
  }

  if (booking.status === BookingStatus.CANCELLED) {
    throw new Error("Ce rendez-vous est déjà annulé.");
  }

  if (booking.status === BookingStatus.COMPLETED) {
    throw new Error("Un rendez-vous déjà honoré ne peut plus être annulé.");
  }

  // Pas encore payé : le créneau était seulement gardé, le salon n'a rien reçu
  if (booking.status === BookingStatus.PENDING_PAYMENT) {
    await releaseBooking(booking.id);
    return { success: true, bookingId, isRefunded: false, refundAmountEuros: 0, message: "Réservation annulée. Rien n'avait été payé en ligne." };
  }

  const primaryItem = booking.items[0];
  const startTime = primaryItem?.startTime || booking.createdAt;
  const now = new Date();

  const hoursRemaining =
    (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
  const delayAllowed = booking.venue.cancellationDelayHours ?? 24;

  const isEligibleForRefund = hoursRemaining >= delayAllowed;
  const paidCents = paidOnlineCents(booking);
  let refundSuccess = false;

  // Délai respecté : ce qui a été payé en ligne est rendu
  if (isEligibleForRefund && paidCents > 0) refundSuccess = await refundBookingPayment(booking.id);

  await db.booking.update({
    where: { id: bookingId },
    data: {
      status: BookingStatus.CANCELLED,
      // Un motif libre pourrait contenir une information médicale
      cancellationReason: booking.venue.activity?.isHealth ? "Annulé par le patient" : reason?.trim() || "Annulé par le client",
      cancelledAt: now,
      cancelledBy: "CLIENT",
    },
  });

  await onBookingCancelled(booking.id);

  // Confirmation au client + alerte au salon (créneau libéré)
  await sendCancellationEmails(booking.id, { cancelledBy: "client", reason: reason?.trim() || null });

  const refundAmountEuros = refundSuccess ? paidCents / 100 : 0;
  let message = "Réservation annulée. Rien n'avait été payé en ligne.";
  if (refundSuccess) {
    message = `Réservation annulée. ${formatEuros(paidCents)} vous sont remboursés sur la carte utilisée, sous 5 à 10 jours.`;
  } else if (paidCents > 0) {
    message = isEligibleForRefund
      ? "Réservation annulée. Le remboursement n'a pas pu partir : contactez le salon."
      : `Réservation annulée. Le délai de ${delayAllowed} h est passé : le salon garde les ${formatEuros(paidCents)} payés en ligne.`;
  }

  return {
    success: true,
    bookingId,
    isRefunded: refundSuccess,
    refundAmountEuros,
    message,
  };
}

/**
 * Crée un avis certifié sur un rendez-vous complété.
 */
export async function createReviewForBooking(
  input: CreateReviewInput,
  user: AccountUser
) {
  const booking = await db.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      customer: true,
      review: true,
      venue: { select: { activity: { select: { isHealth: true } } } },
    },
  });

  if (!booking) {
    throw new Error("Réservation introuvable.");
  }

  const isOwner =
    booking.customer?.userId === user.id ||
    booking.clientEmail === user.email ||
    (user.phone && booking.clientPhone === user.phone);

  if (!isOwner && user.role !== Role.ADMIN) {
    throw new Error("Vous n'êtes pas autorisé à laisser un avis sur cette réservation.");
  }

  if (booking.venue.activity?.isHealth) {
    throw new Error("Les avis ne sont pas ouverts pour les professionnels de santé.");
  }

  if (booking.review) {
    throw new Error("Un avis a déjà été publié pour cette réservation.");
  }

  if (booking.status !== BookingStatus.COMPLETED) {
    throw new Error("Seul un rendez-vous honoré (terminé) peut faire l'objet d'un avis client.");
  }

  const authorName =
    `${user.firstName} ${user.lastName}`.trim() || booking.clientName;

  const review = await db.review.create({
    data: {
      venueId: booking.venueId,
      bookingId: booking.id,
      userId: user.id,
      authorName,
      rating: input.rating,
      comment: input.comment.trim(),
      isVerified: true,
    },
  });

  return review;
}

/**
 * Met à jour les informations du profil client.
 */
export async function updateCustomerProfile(
  userId: string,
  input: UpdateCustomerProfileInput
) {
  const user = await db.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName ? { firstName: input.firstName.trim() } : {}),
      ...(input.lastName ? { lastName: input.lastName.trim() } : {}),
      ...(input.phone ? { phone: input.phone.trim() } : {}),
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      createdAt: true,
    },
  });

  // Mettre à jour les CRM Customer associés
  if (input.firstName || input.lastName || input.phone) {
    await db.customerCRM.updateMany({
      where: { userId },
      data: {
        ...(input.firstName ? { firstName: input.firstName.trim() } : {}),
        ...(input.lastName ? { lastName: input.lastName.trim() } : {}),
        ...(input.phone ? { phone: input.phone.trim() } : {}),
      },
    });
  }

  return user;
}
