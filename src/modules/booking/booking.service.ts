import { randomBytes } from "node:crypto";
import { resolvePaymentMode, venuePaymentPolicy } from "@/modules/booking/online-payment";
import { db } from "@/lib/db";
import { phoneVariants } from "@/lib/phone";
import { onBookingCancelled } from "@/modules/shop/orders.service";
import { BookingChannel, BookingStatus, PaymentStatus } from "@prisma/client";
import { bookingWindowError, computeOnlinePaymentCents, findClosure } from "@/modules/booking/booking-policy";
import { venueWords, type VisitType } from "@/modules/health/health";
import { computeCommission, resolveCommissionRate } from "@/modules/billing/commission";
import { getPlatformSettings, toCommissionPolicy } from "@/modules/billing/platform-settings.service";
import { hasActiveAccess, resolveSubscriptionState } from "@/modules/billing/subscription-state";
import { LockService } from "@/modules/availability/lock.service";
import { planItems } from "@/modules/availability/capacity";
import { AGENDA_TX, capacityServiceSelect, inRequestedOrder, loadDayCapacity, localStart, lockAgenda } from "@/modules/availability/day-capacity";

export interface CreateBookingInput {
  venueId: string;
  serviceIds: string[];
  staffId?: string | null;
  startTime: string | Date;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  notes?: string;
  /** Santé : première visite ou suivi, et nom du proche concerné. */
  visitType?: VisitType;
  patientName?: string;
  userId?: string | null;
  /** Origine de la réservation : détermine l'application de la commission. */
  channel?: BookingChannel;
}

export async function createBookingTransaction(input: CreateBookingInput) {
  const { venueId, serviceIds, staffId, notes, userId, customer: customerInput } = input;
  const channel = input.channel ?? BookingChannel.MARKETPLACE;

  if (!serviceIds || serviceIds.length === 0) {
    throw new Error("Veuillez sélectionner au moins une prestation.");
  }

  const startDate = new Date(input.startTime);
  if (isNaN(startDate.getTime())) {
    throw new Error("Date et heure de réservation invalides.");
  }

  // 1. Récupération de l'établissement
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    include: {
      activity: true,
      staff: { where: { isActive: true } },
      closures: { where: { endDate: { gte: new Date(startDate.toISOString().slice(0, 10)) } } },
      subscription: { include: { plan: true } },
    },
  });

  if (!venue) {
    throw new Error("Établissement introuvable.");
  }

  const platformSetting = await getPlatformSettings();
  const isHealth = venue.activity?.isHealth ?? false;

  // Réservations en ligne : plateforme ouverte et abonnement du salon actif
  if (channel !== BookingChannel.IN_SALON) {
    if (platformSetting.maintenanceMode) {
      throw new Error("La réservation en ligne est momentanément indisponible. Veuillez réessayer un peu plus tard.");
    }
    if (venue.subscription && !hasActiveAccess(resolveSubscriptionState(venue.subscription))) {
      throw new Error("Cet établissement ne prend pas de réservation en ligne pour le moment. Contactez-le directement.");
    }
    if (isHealth && !platformSetting.healthEnabled) {
      throw new Error("Cet établissement ne prend pas de réservation en ligne pour le moment. Contactez-le directement.");
    }
    if (isHealth && !input.visitType) throw new Error("Indiquez s'il s'agit d'une première visite ou d'un suivi.");
    if (!venue.onlineBookingEnabled) {
      throw new Error("Cet établissement ne prend pas de réservation en ligne pour le moment. Contactez-le directement.");
    }
    const windowError = bookingWindowError(startDate, {
      minNoticeMinutes: venue.minBookingNoticeMinutes,
      maxAdvanceDays: venue.maxBookingAdvanceDays,
    });
    if (windowError) throw new Error(windowError);
    // Date locale du salon (le fuseau peut décaler le jour par rapport à l'UTC)
    const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: venue.timezone || "Europe/Paris" }).format(startDate);
    const closure = findClosure(localDate, venue.closures);
    if (closure) {
      throw new Error(
        closure.label
          ? `L'établissement est fermé à cette date (${closure.label}).`
          : "L'établissement est exceptionnellement fermé à cette date."
      );
    }
  }

  // 2. Récupération et vérification des prestations
  const found = await db.service.findMany({
    where: {
      id: { in: serviceIds },
      venueId,
      isActive: true,
    },
    include: capacityServiceSelect,
  });
  const services = inRequestedOrder(found, serviceIds);

  if (services.length !== serviceIds.length) {
    throw new Error("Une ou plusieurs prestations sélectionnées ne sont plus disponibles.");
  }

  // 3. Calculs financiers
  const subtotalCents = services.reduce((acc, s) => acc + s.priceCents, 0);

  // Montant réglé en ligne selon la politique du salon (aucun, acompte ou totalité).
  // Un rendez-vous saisi en salon n'est jamais soumis à paiement en ligne.
  const depositCents =
    channel === BookingChannel.IN_SALON
      ? 0
      : computeOnlinePaymentCents(services, venuePaymentPolicy(venue, resolvePaymentMode(platformSetting)));

  const remainingCents = Math.max(0, subtotalCents - depositCents);
  // Santé : aucune commission, même si un taux a été négocié
  const commissionPolicy = { ...toCommissionPolicy(platformSetting), ...(isHealth && { mode: "DISABLED" as const }) };
  const commissionRate = resolveCommissionRate({
    venueRate: venue.commissionRate,
    venueRateUntil: venue.commissionRateUntil,
    activityRate: venue.activity?.commissionRate,
    planRate: venue.subscription?.plan.commissionRate ?? null,
    platformRate: platformSetting.defaultCommissionRate,
  });

  // 4. Exécution atomique sous transaction Prisma
  return await db.$transaction(async (tx) => {
    // 4.1 Une réservation à la fois par salon, puis on revérifie que la place est encore libre
    await lockAgenda(tx, venueId);

    // Choix de l'artisan désactivé par le salon : attribution automatique
    const wanted = venue.allowStaffChoice && staffId && staffId !== "any" ? staffId : null;
    if (wanted && !venue.staff.some((s) => s.id === wanted)) {
      throw new Error("L'artisan sélectionné n'est pas disponible pour cet établissement.");
    }

    const timezone = venue.timezone || "Europe/Paris";
    const local = localStart(startDate, timezone);
    const day = await loadDayCapacity(tx, { venueId, date: local.date, timezone, bufferMinutes: venue.bufferMinutes, services });
    const check = day.check(local.minutes, startDate, wanted);
    if (check.free.length === 0) {
      throw new Error(
        "reason" in check && check.reason === "taken"
          ? "Ce créneau vient d'être réservé par un autre client. Veuillez choisir un autre horaire."
          : `Cet horaire n'est pas proposé par ${venueWords(isHealth).theVenue}. Veuillez en choisir un autre.`
      );
    }
    const { staffId: resolvedStaffId, resourceIds } = check.free[0];

    // 4.2 Une ligne par prestation, avec sa cabine et son temps de pose
    const itemsData = planItems(services, startDate).map(({ service, ...times }, i) => ({
      ...times,
      serviceId: service.id,
      staffId: resolvedStaffId,
      resourceId: resourceIds[i],
      priceCents: service.priceCents,
    }));

    // 4.3 Profil Client CRM (Rapprochement par e-mail ou téléphone)
    const normalizedEmail = customerInput.email.toLowerCase().trim();
    const normalizedPhone = customerInput.phone.trim();

    let customer = await tx.customerCRM.findFirst({
      where: {
        venueId,
        OR: [
          { email: normalizedEmail },
          { phone: { in: phoneVariants(normalizedPhone) } },
        ],
      },
    });

    const nameParts = customerInput.name.trim().split(" ");
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || "";

    // Un client déjà présent dans le fichier du salon est un habitué : pas de commission « nouveau client »
    // Un premier essai abandonné avant paiement ne fait pas de lui un habitué.
    const isNewClient =
      !customer ||
      (customer.totalVisits === 0 &&
        (await tx.booking.count({ where: { customerId: customer.id, paymentStatus: "FAILED" } })) > 0 &&
        (await tx.booking.count({ where: { customerId: customer.id, paymentStatus: { not: "FAILED" } } })) === 0);
    const commission = computeCommission(commissionPolicy, {
      channel,
      isNewClient,
      totalCents: subtotalCents,
      onlineCents: depositCents,
      rate: commissionRate,
    });

    if (!customer) {
      customer = await tx.customerCRM.create({
        data: {
          venueId,
          userId: userId || null,
          firstName,
          lastName,
          email: normalizedEmail,
          phone: normalizedPhone,
          totalVisits: 0, // Comptée à l'encaissement
          totalSpentCents: 0,
        },
      });
    } else {
      await tx.customerCRM.update({
        where: { id: customer.id },
        data: {
          userId: userId || customer.userId,
        },
      });
    }

    // 4.4 Génération de la référence unique (#BEL-XXXXX)
    const randomCode = Math.floor(10000 + Math.random() * 90000).toString();
    const reference = `#BEL-${randomCode}`;

    // 4.5 Création de la réservation
    const initialStatus = depositCents > 0 ? BookingStatus.PENDING_PAYMENT : BookingStatus.CONFIRMED;
    const initialPaymentStatus = PaymentStatus.PENDING;

    const booking = await tx.booking.create({
      data: {
        reference,
        venueId,
        customerId: customer.id,
        clientName: customerInput.name.trim(),
        clientPhone: normalizedPhone,
        clientEmail: normalizedEmail,
        status: initialStatus,
        totalPriceCents: subtotalCents,
        depositCents,
        remainingCents,
        paymentStatus: initialPaymentStatus,
        ...(depositCents > 0 && {
          paymentToken: randomBytes(24).toString("base64url"),
          paymentExpiresAt: new Date(Date.now() + platformSetting.paymentHoldMinutes * 60_000),
        }),
        channel,
        isNewClient,
        commissionRate: commission.rate,
        commissionCents: commission.commissionCents,
        commissionCollectedCents: commission.collectedCents,
        paymentFeeCents: commission.paymentFeeCents,
        // Champ masqué pour ce métier : rien n'est conservé, même si l'appel l'envoie
        notes: isHealth || (channel !== BookingChannel.IN_SALON && venue.activity?.clientNotes === false) ? null : notes || null,
        ...(isHealth && { visitType: input.visitType, patientName: input.patientName?.trim() || null }),
        items: {
          create: itemsData,
        },
      },
      include: {
        venue: {
          select: {
            id: true,
            name: true,
            slug: true,
            address: true,
            city: true,
            postalCode: true,
            phone: true,
            currency: true,
          },
        },
        items: {
          include: {
            service: true,
            staff: {
              select: {
                id: true,
                name: true,
                role: true,
                avatarUrl: true,
              },
            },
          },
        },
        customer: true,
      },
    });

    // 4.6 Libération d'éventuels verrous temporaires
    const lockKey = LockService.generateLockKey(venueId, resolvedStaffId, startDate);
    await LockService.releaseLock(lockKey);

    return {
      booking: {
        ...booking,
        startTime: startDate.toISOString(),
        endTime: itemsData[itemsData.length - 1].endTime.toISOString(),
        staffId: resolvedStaffId,
        staff: booking.items[0]?.staff,
      },
      /** Page de paiement à ouvrir ; null quand le rendez-vous est déjà confirmé. */
      paymentUrl: booking.paymentToken ? `/pay/${booking.paymentToken}` : null,
      depositCents,
      remainingCents,
      isConfirmed: initialStatus === BookingStatus.CONFIRMED,
    };
  }, AGENDA_TX);
}

export async function cancelBooking(bookingId: string, reason?: string) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
  });

  if (!booking) {
    throw new Error("Réservation introuvable.");
  }

  if (booking.status === BookingStatus.CANCELLED) {
    return booking;
  }

  const cancelled = await db.booking.update({
    where: { id: bookingId },
    data: {
      status: BookingStatus.CANCELLED,
      cancellationReason: reason || null,
      cancelledAt: new Date(),
    },
  });
  await onBookingCancelled(bookingId);
  return cancelled;
}
