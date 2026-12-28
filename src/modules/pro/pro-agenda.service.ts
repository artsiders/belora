import { refundBookingPayment } from "@/modules/booking/payment.service";
import { movePause, planItems, type BookedItem } from "@/modules/availability/capacity";
import { AGENDA_TX, capacityServiceSelect, findAgendaConflict, lockAgenda } from "@/modules/availability/day-capacity";
import { toProService } from "@/modules/pro/pro-service";
import { PAYMENT_GRACE_MS, paidOnlineCents } from "@/modules/booking/online-payment";
import { db } from "@/lib/db";
import { phoneVariants } from "@/lib/phone";
import { onBookingCancelled, onBookingMoved } from "@/modules/shop/orders.service";
import { auth } from "@/lib/auth";
import { hasAccess, type AccessNeed, type VenueAccess } from "@/modules/pro/access";
import { isTestIdentityFallbackAllowed } from "@/lib/test-identity";
import { BookingStatus, PaymentStatus, type Prisma } from "@prisma/client";
import { sendCancellationEmails } from "@/lib/email";
import {
  timeStringToMinutes,
  minutesToTimeString,
  createUtcDateFromLocal,
  formatUtcToLocalParts,
  getDayOfWeekFromDateString,
} from "@/modules/availability/time-utils";
import {
  CreateProAppointmentInput,
  UpdateProAppointmentInput,
  ClockInStaffInput,
  UpdateStaffPresenceInput,
} from "@/lib/validations/pro-agenda.schema";
import { visitTypeLabel } from "@/modules/health/health";
import { isHealthVenue } from "@/modules/health/health.service";
import { ProAppointment, ProStaffMember, ProResource, ProService, ProClient } from "@/lib/data/pro-mock-data";

const FULL_ACCESS: VenueAccess = { isManager: true, permissions: [], staffId: null };

/** Droits d'un utilisateur dans un salon, relus en base à chaque requête ; null s'il n'y a aucun accès. */
async function resolveVenueAccess(venueId: string, userId: string): Promise<VenueAccess | null> {
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    select: { ownerId: true, staff: { where: { userId, isActive: true }, select: { id: true, permissions: true }, take: 1 } },
  });
  if (!venue) return null;
  const member = venue.staff[0];
  if (venue.ownerId === userId) return { ...FULL_ACCESS, staffId: member?.id ?? null };
  if (member) return { isManager: false, permissions: member.permissions, staffId: member.id };
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role === "ADMIN" ? FULL_ACCESS : null;
}

/**
 * Salon actif et droits de la personne connectée. `need` : accès exigé, sinon 403.
 * L'identité vient toujours de la session ; seuls les tests peuvent s'en passer.
 */
export async function getProVenueContext(
  request?: Request,
  need?: AccessNeed
): Promise<{ venueId: string; userId?: string; access: VenueAccess } | { error: string; status: number }> {
  let session = null;
  try {
    session = await auth();
  } catch {
    // Hors d'une requête (tests) : aucune session
  }
  const userId = session?.user?.id;
  const testMode = isTestIdentityFallbackAllowed();
  if (!userId && !testMode) {
    return { error: "Non autorisé. Accès réservé aux professionnels connectés.", status: 401 };
  }

  // Salon demandé : paramètre, en-tête x-venue-id ou cookie belora_active_venue_id
  const cookieVenueId = (request?.headers.get("cookie") || "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("belora_active_venue_id="))
    ?.split("=")[1];
  const requestedId =
    (request && new URL(request.url).searchParams.get("venueId")) || request?.headers.get("x-venue-id") || cookieVenueId;
  const requested = requestedId ? await db.venue.findUnique({ where: { id: requestedId }, select: { id: true } }) : null;

  if (userId) {
    const venueId = requested?.id ?? session?.user?.venueId;
    if (venueId) {
      const access = await resolveVenueAccess(venueId, userId);
      if (!access) return { error: "Accès refusé à cet établissement.", status: 403 };
      if (need && !hasAccess(access, need)) {
        return {
          error: need === "MANAGER" ? "Cette action est réservée au gérant de l'établissement." : "Le gérant ne vous a pas ouvert cet accès.",
          status: 403,
        };
      }
      return { venueId, userId, access };
    }
  }

  // Tests uniquement : salon demandé, sinon le premier de la base
  if (testMode) {
    const fallback = requested ?? (await db.venue.findFirst({ select: { id: true }, orderBy: { createdAt: "asc" } }));
    if (fallback) return { venueId: fallback.id, userId, access: FULL_ACCESS };
  }
  return { error: "Non autorisé. Accès réservé aux professionnels connectés.", status: 401 };
}

/** Un collaborateur limité à son agenda ne touche qu'à ses propres rendez-vous. */
export async function isOwnAppointment(venueId: string, id: string, staffId: string): Promise<boolean> {
  const count = await db.booking.count({
    where: { venueId, OR: [{ id }, { reference: id }, { items: { some: { id } } }], items: { some: { staffId }, every: { staffId } } },
  });
  return count > 0;
}

/**
 * Mappe un statut Prisma vers le statut attendu par l'interface Pro.
 */
function mapPrismaStatusToPro(status: BookingStatus): ProAppointment["status"] {
  switch (status) {
    case BookingStatus.COMPLETED:
      return "completed";
    case BookingStatus.CANCELLED:
      return "cancelled";
    case BookingStatus.NO_SHOW:
      return "no_show";
    case BookingStatus.PENDING_PAYMENT:
    case BookingStatus.CONFIRMED:
    default:
      return "confirmed";
  }
}

/**
 * Mappe un statut d'interface Pro vers le statut Prisma.
 */
function mapProStatusToPrisma(status: string): BookingStatus {
  const s = status.toLowerCase();
  switch (s) {
    case "completed":
      return BookingStatus.COMPLETED;
    case "cancelled":
      return BookingStatus.CANCELLED;
    case "no_show":
      return BookingStatus.NO_SHOW;
    case "confirmed":
    case "in_progress":
    default:
      return BookingStatus.CONFIRMED;
  }
}

/** Temps de pose affiché dans l'agenda, en heure locale. */
function pauseTimes(item: BookedItem): Pick<ProAppointment, "pauseStart" | "pauseEnd"> {
  if (!item.pauseStart || !item.pauseEnd) return {};
  return { pauseStart: formatUtcToLocalParts(item.pauseStart).time, pauseEnd: formatUtcToLocalParts(item.pauseEnd).time };
}

const CONFLICT_MESSAGES = {
  staff: "Ce collaborateur a déjà un rendez-vous sur cette plage horaire.",
  resource: "Cette cabine ou ce poste est déjà pris sur cette plage horaire.",
};

/** Refuse le rendez-vous si la personne ou la cabine est déjà prise. */
async function assertAgendaFree(tx: Prisma.TransactionClient, item: Parameters<typeof findAgendaConflict>[1]) {
  // Relu sous le verrou de l'agenda : la personne a pu être retirée de l'équipe entre-temps
  if (!(await tx.staffMember.count({ where: { id: item.staffId, venueId: item.venueId, isActive: true } }))) {
    throw new Error("Cette personne ne fait plus partie de l'équipe. Choisissez quelqu'un d'autre.");
  }
  const conflict = await findAgendaConflict(tx, item);
  if (conflict) throw new Error(CONFLICT_MESSAGES[conflict]);
}

/**
 * Récupère les rendez-vous du salon pour une plage temporelle.
 */
export async function getProAppointments(params: {
  venueId: string;
  startDate?: string;
  endDate?: string;
  staffId?: string;
  status?: string;
}): Promise<ProAppointment[]> {
  const { venueId, startDate, endDate, staffId, status } = params;

  // Calcul des bornes UTC
  let rangeStart: Date;
  let rangeEnd: Date;

  if (startDate) {
    rangeStart = createUtcDateFromLocal(startDate, 0);
  } else {
    // Par défaut : 30 jours dans le passé
    rangeStart = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  }

  if (endDate) {
    rangeEnd = createUtcDateFromLocal(endDate, 23 * 60 + 59);
  } else if (startDate) {
    // Si startDate seul est fourni : jusqu'à la fin de cette même journée
    rangeEnd = createUtcDateFromLocal(startDate, 23 * 60 + 59);
  } else {
    // Par défaut : 60 jours dans le futur
    rangeEnd = new Date(Date.now() + 60 * 24 * 3600 * 1000);
  }

  const items = await db.bookingItem.findMany({
    where: {
      booking: {
        venueId,
        ...(status ? { status: mapProStatusToPrisma(status) } : {}),
        // Paiement en ligne abandonné : jamais devenu un rendez-vous
        paymentStatus: { not: "FAILED" },
        NOT: { status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt: { not: null, lte: new Date(Date.now() - PAYMENT_GRACE_MS) } },
      },
      startTime: {
        gte: rangeStart,
        lte: rangeEnd,
      },
      ...(staffId ? { staffId } : {}),
    },
    include: {
      booking: {
        include: {
          customer: true,
        },
      },
      service: true,
      staff: true,
      resource: true,
    },
    orderBy: {
      startTime: "asc",
    },
  });

  return items.map((item) => {
    const { date, time: startTimeStr } = formatUtcToLocalParts(item.startTime);
    const { time: endTimeStr } = formatUtcToLocalParts(item.endTime);

    return {
      id: item.booking.id,
      clientId: item.booking.customerId || item.booking.customer?.id || "",
      clientName: item.booking.clientName,
      clientPhone: item.booking.clientPhone,
      clientEmail: item.booking.clientEmail || "",
      serviceId: item.serviceId,
      serviceName: item.service.name,
      staffId: item.staffId,
      staffName: item.staff.name,
      resourceId: item.resourceId || undefined,
      resourceName: item.resource?.name || undefined,
      date,
      startTime: startTimeStr,
      endTime: endTimeStr,
      ...pauseTimes(item),
      price: item.priceCents / 100,
      depositPaid: paidOnlineCents(item.booking) / 100,
      awaitingPayment: item.booking.status === BookingStatus.PENDING_PAYMENT,
      status: mapPrismaStatusToPro(item.booking.status),
      isRecurring: (item.booking.customer?.totalVisits ?? 0) > 1,
      visitType: visitTypeLabel(item.booking.visitType),
      patientName: item.booking.patientName || undefined,
      notes: item.booking.notes || undefined,
    };
  });
}

/**
 * Création manuelle d'un rendez-vous pris au salon ou par téléphone.
 */
export async function createManualProAppointment(
  input: CreateProAppointmentInput & { venueId: string }
): Promise<ProAppointment> {
  const { venueId } = input;

  // 1. Récupération et vérification de la prestation
  const service = await db.service.findFirst({
    where: { id: input.serviceId, venueId, isActive: true },
    include: capacityServiceSelect,
  });
  if (!service) {
    throw new Error("Prestation introuvable ou inactive.");
  }

  // 2. Récupération et vérification du collaborateur
  const staff = await db.staffMember.findFirst({
    where: { id: input.staffId, venueId, isActive: true },
  });
  if (!staff) {
    throw new Error("Collaborateur introuvable ou inactif.");
  }

  // 3. Récupération de la ressource optionnelle
  let resource = null;
  if (input.resourceId) {
    resource = await db.resource.findFirst({
      where: { id: input.resourceId, venueId, isActive: true },
    });
    if (!resource) throw new Error("Cabine ou poste introuvable.");
  }

  // 4. Calcul précis des horaires UTC
  const startMinutes = timeStringToMinutes(input.startTime);
  const endMinutes = input.endTime
    ? timeStringToMinutes(input.endTime)
    : startMinutes + service.durationMinutes;

  const startUtc = createUtcDateFromLocal(input.date, startMinutes);
  const endUtc = createUtcDateFromLocal(input.date, endMinutes);

  if (endUtc <= startUtc) throw new Error("L'heure de fin doit suivre l'heure de début.");

  const isHealth = await isHealthVenue(venueId);
  const [planned] = planItems([service], startUtc);
  const times = { startTime: startUtc, endTime: endUtc, ...movePause(planned, startUtc, endUtc) };

  return db.$transaction(async (tx) => {
    // 5. Un rendez-vous à la fois par salon : la personne et la cabine doivent être libres
    await lockAgenda(tx, venueId);
    let resourceId = resource?.id ?? null;
    await assertAgendaFree(tx, { ...times, venueId, staffId: staff.id, resourceId });

    // La prestation demande une cabine et le salon n'en a pas choisi : la première libre
    if (!resourceId && service.resources.length > 0) {
      for (const { id } of service.resources) {
        if ((await findAgendaConflict(tx, { ...times, venueId, staffId: staff.id, resourceId: id })) === null) {
          resourceId = id;
          break;
        }
      }
      if (!resourceId) throw new Error("Aucune cabine ou aucun poste adapté n'est libre sur cette plage horaire.");
    }

    // 6. Résolution ou création de la fiche client CRM
    let customer = null;
    if (input.clientId) {
      customer = await tx.customerCRM.findFirst({
        where: { id: input.clientId, venueId },
      });
    }

    if (!customer && input.clientPhone) {
      customer = await tx.customerCRM.findFirst({
        where: { venueId, phone: { in: phoneVariants(input.clientPhone) } },
      });
    }

    const priceCents =
      input.price !== undefined ? Math.round(input.price * 100) : service.priceCents;

    if (!customer) {
      const nameParts = input.clientName.trim().split(" ");
      const firstName = nameParts[0] || "Client";
      const lastName = nameParts.slice(1).join(" ") || "Salon";

      customer = await tx.customerCRM.create({
        data: {
          venueId,
          firstName,
          lastName,
          phone: input.clientPhone,
          email: input.clientEmail || null,
          // Visites, dépenses et dernière visite sont comptées à l'encaissement, pas à la réservation
          totalVisits: 0,
          totalSpentCents: 0,
        },
      });
    }

    // 7. Création de la réservation et de son BookingItem
    const reference = `#BEL-${Math.floor(10000 + Math.random() * 90000)}`;

    const booking = await tx.booking.create({
      data: {
        reference,
        venueId,
        channel: "IN_SALON",
        customerId: customer.id,
        clientName: input.clientName,
        clientPhone: input.clientPhone,
        clientEmail: input.clientEmail || customer.email || null,
        status: BookingStatus.CONFIRMED,
        totalPriceCents: priceCents,
        // Saisi par le salon : rien n'est payé en ligne
        depositCents: 0,
        remainingCents: priceCents,
        paymentStatus: PaymentStatus.PENDING,
        notes: isHealth ? null : input.notes,
        items: {
          create: {
            serviceId: service.id,
            staffId: staff.id,
            resourceId,
            ...times,
            priceCents,
          },
        },
      },
      include: {
        items: {
          include: {
            service: true,
            staff: true,
            resource: true,
          },
        },
        customer: true,
      },
    });

    const createdItem = booking.items[0];
    const { date, time: startTimeStr } = formatUtcToLocalParts(createdItem.startTime);
    const { time: endTimeStr } = formatUtcToLocalParts(createdItem.endTime);

    return {
      id: booking.id,
      clientId: customer.id,
      clientName: booking.clientName,
      clientPhone: booking.clientPhone,
      clientEmail: booking.clientEmail || "",
      serviceId: createdItem.serviceId,
      serviceName: createdItem.service.name,
      staffId: createdItem.staffId,
      staffName: createdItem.staff.name,
      resourceId: createdItem.resourceId || undefined,
      resourceName: createdItem.resource?.name || undefined,
      date,
      startTime: startTimeStr,
      endTime: endTimeStr,
      ...pauseTimes(createdItem),
      price: createdItem.priceCents / 100,
      depositPaid: 0,
      status: mapPrismaStatusToPro(booking.status),
      isRecurring: (customer.totalVisits ?? 0) > 1,
      notes: booking.notes || undefined,
    };
  }, AGENDA_TX);
}

/**
 * Mise à jour d'un rendez-vous (déplacement horaire, changement collaborateur, statut).
 */
export async function updateProAppointment(
  appointmentId: string,
  input: UpdateProAppointmentInput & { venueId: string }
): Promise<ProAppointment> {
  const { venueId } = input;

  // Recherche par Booking.id ou Booking.reference ou BookingItem.id
  let booking = await db.booking.findFirst({
    where: {
      venueId,
      OR: [{ id: appointmentId }, { reference: appointmentId }],
    },
    include: {
      items: {
        include: {
          service: true,
          staff: true,
          resource: true,
        },
      },
      customer: true,
    },
  });

  if (!booking) {
    const item = await db.bookingItem.findUnique({
      where: { id: appointmentId },
      include: {
        booking: {
          include: {
            items: {
              include: {
                service: true,
                staff: true,
                resource: true,
              },
            },
            customer: true,
          },
        },
      },
    });

    if (item && item.booking.venueId === venueId) {
      booking = item.booking;
    }
  }

  if (!booking) {
    throw new Error("Rendez-vous introuvable.");
  }

  const primaryItem = booking.items[0];
  if (!primaryItem) {
    throw new Error("Le rendez-vous ne contient aucune prestation associée.");
  }

  // Cabinet de santé : ni note, ni motif libre
  if (await isHealthVenue(venueId)) input = { ...input, notes: undefined, cancellationReason: undefined };

  // 1. Mise à jour du statut
  let updatedBookingStatus = booking.status;
  let cancelledAt = booking.cancelledAt;
  let cancellationReason = booking.cancellationReason;
  let cancelledBy = booking.cancelledBy;

  if (input.status) {
    updatedBookingStatus = mapProStatusToPrisma(input.status);
    // « Confirmé » affiché pour un créneau en attente de paiement : seul le paiement le confirme
    if (booking.status === BookingStatus.PENDING_PAYMENT && updatedBookingStatus === BookingStatus.CONFIRMED) updatedBookingStatus = booking.status;
    if (updatedBookingStatus === BookingStatus.CANCELLED && booking.status !== BookingStatus.CANCELLED) {
      cancelledBy = "VENUE";
      cancelledAt = new Date();
      cancellationReason = input.cancellationReason || "Annulé par le salon";
    }
  }

  // 2. Déplacement horaire ou changement collaborateur / ressource
  let newStartTime = primaryItem.startTime;
  let newEndTime = primaryItem.endTime;
  let newStaffId = primaryItem.staffId;
  let newResourceId = primaryItem.resourceId;

  if (input.staffId) {
    const staff = await db.staffMember.findFirst({
      where: { id: input.staffId, venueId, isActive: true },
    });
    if (!staff) throw new Error("Nouveau collaborateur introuvable.");
    newStaffId = staff.id;
  }

  if (input.resourceId !== undefined) {
    newResourceId = input.resourceId || null;
    if (newResourceId) {
      const resource = await db.resource.findFirst({ where: { id: newResourceId, venueId, isActive: true } });
      if (!resource) throw new Error("Cabine ou poste introuvable.");
    }
  }

  if (input.date || input.startTime || input.endTime) {
    const currentParts = formatUtcToLocalParts(primaryItem.startTime);
    const targetDate = input.date || currentParts.date;
    const targetStart = input.startTime || currentParts.time;

    const startMin = timeStringToMinutes(targetStart);
    let endMin: number;

    if (input.endTime) {
      endMin = timeStringToMinutes(input.endTime);
    } else {
      const currentDuration = Math.round(
        (primaryItem.endTime.getTime() - primaryItem.startTime.getTime()) / (60 * 1000)
      );
      endMin = startMin + currentDuration;
    }

    newStartTime = createUtcDateFromLocal(targetDate, startMin);
    newEndTime = createUtcDateFromLocal(targetDate, endMin);
  }
  if (newEndTime <= newStartTime) throw new Error("L'heure de fin doit suivre l'heure de début.");

  const newTimes = { startTime: newStartTime, endTime: newEndTime, ...movePause(primaryItem, newStartTime, newEndTime) };

  // Un rendez-vous annulé ne prend plus de place : on vérifie aussi quand il est rétabli
  const takesNewPlace =
    updatedBookingStatus !== BookingStatus.CANCELLED &&
    (booking.status === BookingStatus.CANCELLED ||
      newStartTime.getTime() !== primaryItem.startTime.getTime() ||
      newEndTime.getTime() !== primaryItem.endTime.getTime() ||
      newStaffId !== primaryItem.staffId ||
      newResourceId !== primaryItem.resourceId);

  // 3. Sauvegarde en transaction
  const updated = await db.$transaction(async (tx) => {
    if (takesNewPlace) {
      await lockAgenda(tx, venueId);
      await assertAgendaFree(tx, { ...newTimes, venueId, staffId: newStaffId, resourceId: newResourceId, excludeItemId: primaryItem.id });
    }
    await tx.bookingItem.update({
      where: { id: primaryItem.id },
      data: {
        ...newTimes,
        staffId: newStaffId,
        resourceId: newResourceId,
      },
    });

    return tx.booking.update({
      where: { id: booking!.id },
      data: {
        status: updatedBookingStatus,
        cancelledAt,
        cancellationReason,
        cancelledBy,
        notes: input.notes !== undefined ? input.notes : booking!.notes,
      },
      include: {
        items: {
          include: {
            service: true,
            staff: true,
            resource: true,
          },
        },
        customer: true,
      },
    });
  }, AGENDA_TX);

  // Annulation par le salon : le client est prévenu (une seule fois, au passage à « annulé »).
  if (booking.status !== BookingStatus.CANCELLED && updated.status === BookingStatus.CANCELLED) {
    await refundBookingPayment(updated.id);
    await onBookingCancelled(updated.id);
    await sendCancellationEmails(updated.id, {
      cancelledBy: "venue",
      reason: input.cancellationReason?.trim() || null,
    });
  }

  if (updated.status !== BookingStatus.CANCELLED && newStartTime.getTime() !== primaryItem.startTime.getTime()) {
    await onBookingMoved(updated.id, newStartTime);
  }

  const updatedItem = updated.items[0];
  const { date, time: startTimeStr } = formatUtcToLocalParts(updatedItem.startTime);
  const { time: endTimeStr } = formatUtcToLocalParts(updatedItem.endTime);

  return {
    id: updated.id,
    clientId: updated.customerId || updated.customer?.id || "",
    clientName: updated.clientName,
    clientPhone: updated.clientPhone,
    clientEmail: updated.clientEmail || "",
    serviceId: updatedItem.serviceId,
    serviceName: updatedItem.service.name,
    staffId: updatedItem.staffId,
    staffName: updatedItem.staff.name,
    resourceId: updatedItem.resourceId || undefined,
    resourceName: updatedItem.resource?.name || undefined,
    date,
    startTime: startTimeStr,
    endTime: endTimeStr,
    ...pauseTimes(updatedItem),
    price: updatedItem.priceCents / 100,
    depositPaid: paidOnlineCents(updated) / 100,
    status: mapPrismaStatusToPro(updated.status),
    isRecurring: (updated.customer?.totalVisits ?? 0) > 1,
    notes: updated.notes || undefined,
  };
}

/**
 * Annulation d'un rendez-vous avec libération du créneau.
 */
export async function deleteProAppointment(
  appointmentId: string,
  venueId: string
): Promise<{ success: boolean; message: string }> {
  return updateProAppointment(appointmentId, {
    venueId,
    status: "cancelled",
  }).then(() => ({ success: true, message: "Rendez-vous annulé avec succès." }));
}

/**
 * Enregistrement du pointage (arrivée / départ) d'un collaborateur pour la journée.
 */
export async function clockInStaffMember(
  input: ClockInStaffInput & { venueId: string }
): Promise<{
  staffId: string;
  clockedIn: boolean;
  clockInTime?: string;
  message: string;
}> {
  const { venueId, staffId, action = "toggle" } = input;

  const staff = await db.staffMember.findFirst({
    where: { id: staffId, venueId, isActive: true },
  });
  if (!staff) {
    throw new Error("Collaborateur introuvable.");
  }

  // Détermination de la date du jour (début et fin de journée)
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  // Recherche d'un pointage ouvert aujourd'hui
  const openClockIn = await db.staffClockIn.findFirst({
    where: {
      staffId: staff.id,
      date: {
        gte: todayStart,
        lte: todayEnd,
      },
      clockOutTime: null,
    },
    orderBy: { clockInTime: "desc" },
  });

  const timeFormatted = now.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (action === "clock-out" || (action === "toggle" && openClockIn)) {
    if (!openClockIn) {
      throw new Error("Aucun pointage d'arrivée ouvert aujourd'hui pour ce collaborateur.");
    }
    await db.staffClockIn.update({
      where: { id: openClockIn.id },
      data: { clockOutTime: now },
    });

    return {
      staffId: staff.id,
      clockedIn: false,
      message: `Départ de ${staff.name} enregistré à ${timeFormatted}.`,
    };
  } else {
    // Enregistrement d'une nouvelle arrivée
    const created = await db.staffClockIn.create({
      data: {
        staffId: staff.id,
        date: todayStart,
        clockInTime: now,
      },
    });

    const clockInStr = created.clockInTime.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    return {
      staffId: staff.id,
      clockedIn: true,
      clockInTime: clockInStr,
      message: `Arrivée de ${staff.name} enregistrée à ${clockInStr}.`,
    };
  }
}

/**
 * Mise à jour des plages de présence planifiées de l'équipe pour la journée.
 */
export async function updateStaffPresence(
  input: UpdateStaffPresenceInput & { venueId: string }
): Promise<{ success: boolean; count: number }> {
  const { venueId, updates, date } = input;

  const targetDateStr = date || new Date().toISOString().split("T")[0];
  const dayOfWeek = getDayOfWeekFromDateString(targetDateStr);

  let updatedCount = 0;

  for (const update of updates) {
    const staff = await db.staffMember.findFirst({
      where: { id: update.staffId, venueId, isActive: true },
    });
    if (!staff) continue;

    await db.staffSchedule.upsert({
      where: {
        staffId_dayOfWeek: {
          staffId: staff.id,
          dayOfWeek,
        },
      },
      create: {
        staffId: staff.id,
        dayOfWeek,
        plannedStart: update.plannedStart,
        plannedEnd: update.plannedEnd,
        isActive: true,
      },
      update: {
        plannedStart: update.plannedStart,
        plannedEnd: update.plannedEnd,
        isActive: true,
      },
    });
    updatedCount++;
  }

  return { success: true, count: updatedCount };
}

/**
 * Récupère les collaborateurs d'un salon avec leurs horaires et état de pointage du jour.
 */
export async function getProStaffMembers(venueId: string): Promise<ProStaffMember[]> {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0 = Dimanche, 1 = Lundi, ...

  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);

  const staff = await db.staffMember.findMany({
    where: { venueId, isActive: true },
    include: {
      user: {
        select: {
          email: true,
          phone: true,
        },
      },
      schedules: {
        where: { dayOfWeek, isActive: true },
      },
      clockIns: {
        where: {
          date: {
            gte: todayStart,
            lte: todayEnd,
          },
        },
        orderBy: { clockInTime: "desc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return staff.map((s) => {
    const todaySchedule = s.schedules[0];
    const plannedStart = todaySchedule?.plannedStart || "09:00";
    const plannedEnd = todaySchedule?.plannedEnd || "19:00";

    const latestClockIn = s.clockIns[0];
    const isClockedIn = Boolean(latestClockIn && !latestClockIn.clockOutTime);

    let clockInTimeStr: string | undefined = undefined;
    if (latestClockIn) {
      clockInTimeStr = latestClockIn.clockInTime.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    // Calcul du temps total pointé aujourd'hui
    let totalMinutesLogged = 0;
    for (const entry of s.clockIns) {
      const endTime = entry.clockOutTime || (isClockedIn ? new Date() : entry.clockInTime);
      const diffMs = endTime.getTime() - entry.clockInTime.getTime();
      totalMinutesLogged += Math.max(0, Math.floor(diffMs / (60 * 1000)));
    }
    const loggedHours = Math.floor(totalMinutesLogged / 60);
    const loggedMinutes = totalMinutesLogged % 60;
    const totalLogged = `${loggedHours}h${String(loggedMinutes).padStart(2, "0")}`;

    return {
      id: s.id,
      name: s.name,
      role: s.role,
      email: s.user?.email ?? "",
      phone: s.user?.phone ?? "",
      avatar: s.avatarUrl || "/images/artisans/artisan-1.jpg",
      color: s.color || "#82385a",
      active: s.isActive,
      presenceToday: {
        plannedStart,
        plannedEnd,
        clockedIn: isClockedIn,
        clockInTime: isClockedIn ? clockInTimeStr : undefined,
        totalLogged,
      },
    };
  });
}

/**
 * Récupère les ressources matérielles (fauteuils, cabines, bacs) d'un salon.
 */
export async function getProResources(venueId: string): Promise<ProResource[]> {
  const resources = await db.resource.findMany({
    where: { venueId, isActive: true },
    orderBy: { name: "asc" },
  });

  return resources.map((r) => {
    let type: "cabin" | "chair" | "room" = "chair";
    const lower = (r.type || "").toLowerCase();
    if (lower.includes("cabine")) type = "cabin";
    else if (lower.includes("pièce") || lower.includes("room")) type = "room";

    return {
      id: r.id,
      name: r.name,
      type,
      typeLabel: r.type,
      color: r.color || "#71717a",
      active: r.isActive,
    };
  });
}

/**
 * Récupère les prestations d'un salon pour les modales de rendez-vous.
 */
export async function getProServices(venueId: string): Promise<ProService[]> {
  const services = await db.service.findMany({
    where: { venueId, isActive: true },
    include: capacityServiceSelect,
    orderBy: [{ category: { order: "asc" } }, { order: "asc" }],
  });
  return services.map(toProService);
}

/**
 * Récupère la liste des clients CRM du salon.
 */
export async function getProClients(
  venueId: string,
  search?: string
): Promise<ProClient[]> {
  const customers = await db.customerCRM.findMany({
    where: {
      venueId,
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: "insensitive" } },
              { lastName: { contains: search, mode: "insensitive" } },
              { phone: { contains: search } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { lastName: "asc" },
    take: 50,
  });

  return customers.map((c) => ({
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    phone: c.phone,
    email: c.email || "",
    createdAt: c.createdAt.toISOString(),
    lastVisit: c.lastVisitAt
      ? c.lastVisitAt.toISOString().split("T")[0]
      : c.createdAt.toISOString().split("T")[0],
    totalVisits: c.totalVisits,
    totalSpent: c.totalSpentCents / 100,
    isVip: c.isVip,
    notes: c.notes || undefined,
  }));
}
