import type { StaffPermission } from "@prisma/client";
import { isPendingAccount, pendingAccountSelect } from "@/modules/pro/staff-account";
import { readHealthDetails, type HealthDetails } from "@/modules/health/health";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { capacityServiceSelect } from "@/modules/availability/day-capacity";
import { toProService } from "@/modules/pro/pro-service";
import { serviceCapacitySchema } from "@/lib/validations/service.schema";
import { UNLOCATED, locateVenue, mapStatus, type MapStatus } from "@/modules/venues/geocoding.service";
import { isIncompleteVenue, publicationStatus } from "./onboarding.service";
import { canReceivePayouts, resolvePaymentMode } from "@/modules/booking/online-payment";
import { assertOwnImages } from "@/modules/media/media.service";
import { resolveSelectedActivity } from "@/modules/activities/activity.service";
import { db } from "@/lib/db";
import { assertWithinPlanLimit, lockPlanUsage } from "@/modules/billing/subscription.service";
import {
  MassPriceAdjustmentInput,
  UpdateEstablishmentInput,
  CashRegisterSettingsInput,
  NotificationSettingsInput,
  UpdateStaffScheduleInput,
  CreateStaffMemberInput,
} from "@/lib/validations/settings.schema";
import { ProService, ProServiceCategory, ProStaffMember } from "@/lib/data/pro-mock-data";

const DAY_NAMES = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
];

// =============================================================================
// CATALOGUE DE PRESTATIONS & CATÉGORIES
// =============================================================================

export async function getProServicesCatalog(venueId: string): Promise<{
  categories: ProServiceCategory[];
  services: ProService[];
}> {
  const [dbCategories, dbServices] = await Promise.all([
    db.serviceCategory.findMany({
      where: { venueId },
      orderBy: { order: "asc" },
    }),
    db.service.findMany({
      where: { venueId, isActive: true },
      include: capacityServiceSelect,
      orderBy: [{ category: { order: "asc" } }, { order: "asc" }],
    }),
  ]);

  const categories: ProServiceCategory[] = dbCategories.map((c, idx) => ({
    id: c.id,
    name: c.name,
    order: c.order ?? idx,
    colorIndicator: "border-l-primary-600",
  }));

  const services: ProService[] = dbServices.map(toProService);

  return { categories, services };
}

export interface UpsertServicePayload {
  name: string;
  categoryId: string;
  durationMinutes: number;
  breakDurationMinutes?: number;
  priceEuros?: number;
  priceCents?: number;
  depositRequired?: boolean;
  depositAmountEuros?: number;
  depositCents?: number;
  description?: string;
  breakStartMinutes?: number | null;
  assignedStaffIds?: string[];
  requiredResourceIds?: string[];
}

/** Temps de pose, personnes habilitées et cabines : vérifiés puis convertis pour la base. */
async function capacityData(
  venueId: string,
  data: Partial<UpsertServicePayload>,
  current: { durationMinutes: number; processingTimeMinutes: number; processingStartMinutes: number | null }
) {
  const parsed = serviceCapacitySchema.safeParse({
    durationMinutes: data.durationMinutes ?? current.durationMinutes,
    breakDurationMinutes: data.breakDurationMinutes ?? current.processingTimeMinutes,
    breakStartMinutes: data.breakStartMinutes === undefined ? current.processingStartMinutes : data.breakStartMinutes,
    assignedStaffIds: data.assignedStaffIds,
    requiredResourceIds: data.requiredResourceIds,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  const { durationMinutes, breakDurationMinutes, breakStartMinutes, assignedStaffIds, requiredResourceIds } = parsed.data;

  const mine = (ids: string[]) => ({ venueId, id: { in: ids } });
  const [staff, resources] = await Promise.all([
    assignedStaffIds ? db.staffMember.findMany({ where: { ...mine(assignedStaffIds), isActive: true }, select: { id: true } }) : undefined,
    requiredResourceIds ? db.resource.findMany({ where: mine(requiredResourceIds), select: { id: true } }) : undefined,
  ]);
  if (staff && staff.length !== assignedStaffIds!.length) throw new Error("Collaborateur introuvable.");
  if (resources && resources.length !== requiredResourceIds!.length) throw new Error("Cabine ou poste introuvable.");

  return {
    durationMinutes,
    processingTimeMinutes: breakDurationMinutes,
    processingStartMinutes: breakDurationMinutes > 0 ? breakStartMinutes : null,
    staff,
    resources,
  };
}

export async function createProService(
  venueId: string,
  data: UpsertServicePayload
): Promise<ProService> {
  const category = await db.serviceCategory.findFirst({
    where: { id: data.categoryId, venueId },
  });
  if (!category) {
    throw new Error("Catégorie de prestation introuvable.");
  }

  const priceCents =
    data.priceCents ?? Math.round((data.priceEuros ?? 0) * 100);
  if (priceCents < 100) {
    throw new Error("Le tarif minimal est de 1,00 €.");
  }

  const depositCents = data.depositRequired
    ? data.depositCents ?? Math.round((data.depositAmountEuros ?? 0) * 100)
    : 0;

  if (depositCents > priceCents) {
    throw new Error("L'acompte ne peut excéder le prix total de la prestation.");
  }

  const maxOrder = await db.service.findFirst({
    where: { venueId, categoryId: data.categoryId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const { staff, resources, ...timing } = await capacityData(venueId, data, {
    durationMinutes: data.durationMinutes,
    processingTimeMinutes: 0,
    processingStartMinutes: null,
  });

  const created = await db.service.create({
    include: capacityServiceSelect,
    data: {
      ...timing,
      staff: { connect: staff },
      resources: { connect: resources },
      venueId,
      categoryId: data.categoryId,
      name: data.name.trim(),
      description: data.description?.trim() || null,
      priceCents,
      depositRequired: Boolean(data.depositRequired),
      depositCents,
      order: (maxOrder?.order ?? 0) + 1,
      isActive: true,
    },
  });

  return toProService(created);
}

export async function updateProService(
  venueId: string,
  serviceId: string,
  data: Partial<UpsertServicePayload>
): Promise<ProService> {
  const existing = await db.service.findFirst({
    where: { id: serviceId, venueId },
  });
  if (!existing) {
    throw new Error("Prestation introuvable.");
  }

  if (data.categoryId && data.categoryId !== existing.categoryId) {
    const cat = await db.serviceCategory.findFirst({
      where: { id: data.categoryId, venueId },
    });
    if (!cat) throw new Error("Catégorie de destination introuvable.");
  }

  let priceCents = existing.priceCents;
  if (data.priceCents !== undefined) {
    priceCents = data.priceCents;
  } else if (data.priceEuros !== undefined) {
    priceCents = Math.round(data.priceEuros * 100);
  }

  let depositRequired = existing.depositRequired;
  if (data.depositRequired !== undefined) {
    depositRequired = data.depositRequired;
  }

  let depositCents = existing.depositCents;
  if (depositRequired) {
    if (data.depositCents !== undefined) {
      depositCents = data.depositCents;
    } else if (data.depositAmountEuros !== undefined) {
      depositCents = Math.round(data.depositAmountEuros * 100);
    }
  } else {
    depositCents = 0;
  }

  if (depositCents > priceCents) {
    throw new Error("L'acompte ne peut excéder le prix total de la prestation.");
  }

  const { staff, resources, ...timing } = await capacityData(venueId, data, existing);

  const updated = await db.service.update({
    where: { id: serviceId },
    include: capacityServiceSelect,
    data: {
      ...timing,
      ...(staff ? { staff: { set: staff } } : {}),
      ...(resources ? { resources: { set: resources } } : {}),
      ...(data.name ? { name: data.name.trim() } : {}),
      ...(data.categoryId ? { categoryId: data.categoryId } : {}),
      ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
      priceCents,
      depositRequired,
      depositCents,
    },
  });

  return toProService(updated);
}

export async function deleteProService(
  venueId: string,
  serviceId: string
): Promise<{ success: boolean; id: string }> {
  const service = await db.service.findFirst({
    where: { id: serviceId, venueId },
    include: { bookingItems: { select: { id: true }, take: 1 } },
  });

  if (!service) {
    throw new Error("Prestation introuvable.");
  }

  if (service.bookingItems.length > 0) {
    // Si la prestation a déjà été réservée, soft delete pour préserver l'historique comptable
    await db.service.update({
      where: { id: serviceId },
      data: { isActive: false },
    });
  } else {
    // Sinon suppression directe
    await db.service.delete({
      where: { id: serviceId },
    });
  }

  return { success: true, id: serviceId };
}

export async function duplicateProService(
  venueId: string,
  serviceId: string
): Promise<ProService> {
  const original = await db.service.findFirst({
    where: { id: serviceId, venueId },
    include: capacityServiceSelect,
  });
  if (!original) {
    throw new Error("Prestation source introuvable.");
  }

  const duplicated = await db.service.create({
    include: capacityServiceSelect,
    data: {
      venueId,
      categoryId: original.categoryId,
      name: `${original.name} (Copie)`,
      description: original.description,
      durationMinutes: original.durationMinutes,
      processingTimeMinutes: original.processingTimeMinutes,
      processingStartMinutes: original.processingStartMinutes,
      staff: { connect: original.staff },
      resources: { connect: original.resources },
      priceCents: original.priceCents,
      depositRequired: original.depositRequired,
      depositCents: original.depositCents,
      order: original.order + 1,
      isActive: true,
    },
  });

  return toProService(duplicated);
}

export async function massUpdatePrices(
  venueId: string,
  data: MassPriceAdjustmentInput
): Promise<{ count: number }> {
  const { categoryId, deltaPercent, deltaFixed } = data;

  const targetServices = await db.service.findMany({
    where: {
      venueId,
      isActive: true,
      ...(categoryId !== "all" ? { categoryId } : {}),
    },
  });

  if (targetServices.length === 0) {
    return { count: 0 };
  }

  await db.$transaction(
    targetServices.map((srv) => {
      let newPriceCents = srv.priceCents;
      if (deltaPercent !== 0) {
        newPriceCents = Math.round(srv.priceCents * (1 + deltaPercent / 100));
      } else if (deltaFixed !== 0) {
        newPriceCents = srv.priceCents + Math.round(deltaFixed * 100);
      }
      newPriceCents = Math.max(100, newPriceCents); // Minimum 1€

      // Mise à jour proportionnelle de l'acompte si nécessaire
      let newDepositCents = srv.depositCents;
      if (srv.depositRequired && srv.priceCents > 0) {
        const depositRatio = srv.depositCents / srv.priceCents;
        newDepositCents = Math.min(newPriceCents, Math.round(newPriceCents * depositRatio));
      }

      return db.service.update({
        where: { id: srv.id },
        data: {
          priceCents: newPriceCents,
          depositCents: newDepositCents,
        },
      });
    })
  );

  return { count: targetServices.length };
}

export async function createServiceCategory(
  venueId: string,
  name: string
): Promise<ProServiceCategory> {
  const maxOrder = await db.serviceCategory.findFirst({
    where: { venueId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const created = await db.serviceCategory.create({
    data: {
      venueId,
      name: name.trim(),
      order: (maxOrder?.order ?? 0) + 1,
    },
  });

  return {
    id: created.id,
    name: created.name,
    order: created.order,
    colorIndicator: "border-l-primary-600",
  };
}

export async function deleteServiceCategory(
  venueId: string,
  categoryId: string
): Promise<{ success: boolean; id: string }> {
  const category = await db.serviceCategory.findFirst({
    where: { id: categoryId, venueId },
    include: { services: { select: { id: true } } },
  });

  if (!category) {
    throw new Error("Catégorie introuvable.");
  }

  // Deactivate or check associated services
  if (category.services.length > 0) {
    await db.service.updateMany({
      where: { categoryId: category.id },
      data: { isActive: false },
    });
  }

  await db.serviceCategory.delete({
    where: { id: categoryId },
  });

  return { success: true, id: categoryId };
}

// =============================================================================
// PARAMÈTRES ÉTABLISSEMENT & HORAIRES
// =============================================================================

export interface FormattedOpeningHour {
  day: string;
  dayIndex: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface FormattedClosure {
  startDate: string; // "YYYY-MM-DD"
  endDate: string;
  label: string | null;
}

export interface FormattedEstablishment {
  id: string;
  slug: string;
  name: string;
  category: string;
  activity: { id: string; name: string } | null;
  isHealth: boolean;
  /** Fiche du cabinet ; null hors santé. */
  health: HealthDetails | null;
  /** Fiche en attente de l'accord de l'équipe. */
  isPending: boolean;
  activityId: string | null;
  serviceVatRateBps: number | null;
  images: string[];
  description: string;
  siret: string;
  vatNumber: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  postalCode: string;
  city: string;
  /** Position du salon sur la carte de recherche. */
  mapStatus: MapStatus;
  cancellationDelayHours: number;
  depositPercentage: number;
  onlinePaymentMode: "NONE" | "DEPOSIT" | "FULL";
  depositScope: "FLAGGED_SERVICES" | "ALL_SERVICES";
  /** Fermé : les choix de paiement sont gardés, mais tout se règle au salon. */
  paymentMode: "OFF" | "TEST" | "LIVE";
  /** Compte de versement : aucun, dossier à terminer, ou prêt. */
  payouts: "NONE" | "INCOMPLETE" | "READY";
  onlineBookingEnabled: boolean;
  minBookingNoticeMinutes: number;
  maxBookingAdvanceDays: number;
  slotStepMinutes: number;
  bufferMinutes: number;
  allowStaffChoice: boolean;
  openingHours: FormattedOpeningHour[];
  closures: FormattedClosure[];
}

function payoutStatus(venue: { stripeAccountId: string | null; stripeChargesEnabled: boolean }) {
  if (!venue.stripeAccountId) return "NONE" as const;
  return canReceivePayouts(venue) || venue.stripeAccountId.startsWith("acct_mock_") ? ("READY" as const) : ("INCOMPLETE" as const);
}

const toDateString = (d: Date) => d.toISOString().slice(0, 10);

export async function getEstablishmentSettings(venueId: string): Promise<FormattedEstablishment> {
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    include: {
      activity: { select: { id: true, name: true, isHealth: true } },
      openingHours: { orderBy: { dayOfWeek: "asc" } },
      // Les fermetures passées n'ont plus d'effet : seules celles en cours ou à venir sont gérées
      closures: {
        where: { endDate: { gte: new Date(new Date().toISOString().slice(0, 10)) } },
        orderBy: { startDate: "asc" },
      },
    },
  });

  if (!venue) {
    throw new Error("Établissement introuvable.");
  }

  const existingHoursMap = new Map(venue.openingHours.map((oh) => [oh.dayOfWeek, oh]));
  // Semaine française : du lundi (1) au dimanche (0)
  const orderedIndices = [1, 2, 3, 4, 5, 6, 0];
  const openingHours: FormattedOpeningHour[] = orderedIndices.map((dayIndex) => {
    const existing = existingHoursMap.get(dayIndex);
    return {
      day: DAY_NAMES[dayIndex],
      dayIndex,
      isOpen: existing?.isOpen ?? (dayIndex >= 2 && dayIndex <= 6),
      openTime: existing?.openTime || "09:30",
      closeTime: existing?.closeTime || "19:30",
      breakStart: existing?.breakStart ?? null,
      breakEnd: existing?.breakEnd ?? null,
    };
  });

  return {
    id: venue.id,
    slug: venue.slug,
    name: venue.name,
    category: venue.tagline || "",
    activity: venue.activity && { id: venue.activity.id, name: venue.activity.name },
    isHealth: venue.activity?.isHealth ?? false,
    health: venue.activity?.isHealth ? readHealthDetails(venue.healthDetails) : null,
    isPending: venue.status === "PENDING_VALIDATION",
    activityId: venue.activityId,
    serviceVatRateBps: venue.serviceVatRateBps,
    images: venue.images,
    description: venue.description || "",
    siret: venue.siret || "",
    vatNumber: venue.vatNumber || "",
    phone: venue.phone || "",
    email: venue.email || "",
    website: venue.website || "",
    address: venue.address,
    postalCode: venue.postalCode,
    city: venue.city,
    mapStatus: mapStatus(venue),
    cancellationDelayHours: venue.cancellationDelayHours,
    depositPercentage: venue.depositPercentage,
    onlinePaymentMode: venue.onlinePaymentMode,
    depositScope: venue.depositScope,
    paymentMode: resolvePaymentMode(await getPlatformSettings()),
    payouts: payoutStatus(venue),
    onlineBookingEnabled: venue.onlineBookingEnabled,
    minBookingNoticeMinutes: venue.minBookingNoticeMinutes,
    maxBookingAdvanceDays: venue.maxBookingAdvanceDays,
    slotStepMinutes: venue.slotStepMinutes,
    bufferMinutes: venue.bufferMinutes,
    allowStaffChoice: venue.allowStaffChoice,
    openingHours,
    closures: venue.closures.map((c) => ({
      startDate: toDateString(c.startDate),
      endDate: toDateString(c.endDate),
      label: c.label,
    })),
  };
}

export async function updateEstablishmentSettings(
  venueId: string,
  input: UpdateEstablishmentInput
): Promise<FormattedEstablishment> {
  const venue = await db.venue.findUnique({ where: { id: venueId }, include: { activity: { select: { isHealth: true } } } });
  if (!venue) throw new Error("Établissement introuvable.");

  const activityChanged = input.activityId !== undefined && input.activityId !== venue.activityId;
  const activity = activityChanged ? await resolveSelectedActivity(input.activityId) : null;

  // Remplir les réglages complète aussi une inscription courte : mêmes règles de mise en ligne
  const wasIncomplete = isIncompleteVenue(venue);
  if (wasIncomplete && !activity) throw new Error("Choisissez votre métier principal.");

  const keepsHealth = activityChanged ? activity?.isHealth : venue.activity?.isHealth;
  // Un numéro vérifié ne se change pas sans nouvel accord
  const rppsChanged = Boolean(keepsHealth && input.health && input.health.rpps !== readHealthDetails(venue.healthDetails).rpps);

  if (input.images) await assertOwnImages(venueId, input.images);

  const addressChanged =
    input.address.trim() !== venue.address || input.postalCode.trim() !== venue.postalCode || input.city.trim() !== venue.city;

  await db.$transaction(async (tx) => {
    await tx.venue.update({
      where: { id: venueId },
      data: {
        ...(input.images ? { images: input.images } : {}),
        ...(activityChanged ? { activityId: activity?.id ?? null } : {}),
        ...(wasIncomplete ? { status: publicationStatus(activity) } : {}),
        // Un métier vérifié ne s'obtient pas en changeant simplement de réglage
        ...((activity?.requiresApproval || rppsChanged) && venue.status === "PUBLISHED" ? { status: "PENDING_VALIDATION" as const } : {}),
        ...(input.serviceVatRateBps !== undefined ? { serviceVatRateBps: input.serviceVatRateBps } : {}),
        ...(keepsHealth && input.health ? { healthDetails: input.health } : {}),
        name: input.name.trim(),
        tagline: input.category?.trim() || null,
        description: input.description?.trim() || null,
        siret: input.siret.replace(/\D/g, ""),
        vatNumber: input.vatNumber.replace(/\s/g, "").toUpperCase() || null,
        phone: input.phone.trim(),
        email: input.email.trim().toLowerCase(),
        website: input.website?.trim() || null,
        address: input.address.trim(),
        postalCode: input.postalCode.trim(),
        city: input.city.trim(),
        ...(addressChanged ? UNLOCATED : {}),
        cancellationDelayHours: input.cancellationDelayHours,
        depositPercentage: input.depositPercentage,
        onlinePaymentMode: input.onlinePaymentMode,
        depositScope: input.depositScope,
        onlineBookingEnabled: input.onlineBookingEnabled,
        minBookingNoticeMinutes: input.minBookingNoticeMinutes,
        maxBookingAdvanceDays: input.maxBookingAdvanceDays,
        slotStepMinutes: input.slotStepMinutes,
        bufferMinutes: input.bufferMinutes,
        allowStaffChoice: input.allowStaffChoice,
      },
    });

    for (const oh of input.openingHours ?? []) {
      const hours = {
        isOpen: oh.isOpen,
        openTime: oh.openTime,
        closeTime: oh.closeTime,
        breakStart: oh.isOpen ? oh.breakStart ?? null : null,
        breakEnd: oh.isOpen ? oh.breakEnd ?? null : null,
      };
      await tx.venueOpeningHour.upsert({
        where: { venueId_dayOfWeek: { venueId, dayOfWeek: oh.dayOfWeek } },
        create: { venueId, dayOfWeek: oh.dayOfWeek, ...hours },
        update: hours,
      });
    }

    // Les fermetures à venir sont remplacées par la liste envoyée ; l'historique passé est conservé
    if (input.closures) {
      const today = new Date(new Date().toISOString().slice(0, 10));
      await tx.venueClosure.deleteMany({ where: { venueId, endDate: { gte: today } } });
      if (input.closures.length > 0) {
        await tx.venueClosure.createMany({
          data: input.closures.map((c) => ({
            venueId,
            startDate: new Date(`${c.startDate}T00:00:00.000Z`),
            endDate: new Date(`${c.endDate}T00:00:00.000Z`),
            label: c.label?.trim() || null,
          })),
        });
      }
    }
  });

  if (addressChanged || mapStatus(venue) === "PENDING") await locateVenue(venueId);
  return getEstablishmentSettings(venueId);
}

// =============================================================================
// GESTION DE L'ÉQUIPE & PLANNINGS HEBDOMADAIRES
// =============================================================================

export interface FormattedStaffWithSchedules extends ProStaffMember {
  /** Fiche du gérant : il garde son accès même sans recevoir de clients. */
  isOwner: boolean;
  permissions: StaffPermission[];
  /** PENDING : invitation envoyée, mot de passe pas encore choisi. */
  account: "NONE" | "PENDING" | "ACTIVE";
  schedules: {
    dayOfWeek: number;
    dayName: string;
    plannedStart: string;
    plannedEnd: string;
    isActive: boolean;
  }[];
}

export async function getTeamSettings(
  venueId: string
): Promise<FormattedStaffWithSchedules[]> {
  const staff = await db.staffMember.findMany({
    where: { venueId, isActive: true },
    include: {
      user: { select: { email: true, phone: true, ...pendingAccountSelect } },
      venue: { select: { ownerId: true } },
      schedules: { orderBy: { dayOfWeek: "asc" } },
      clockIns: {
        where: {
          date: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
            lte: new Date(new Date().setHours(23, 59, 59, 999)),
          },
        },
        orderBy: { clockInTime: "desc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const todayIndex = new Date().getDay();

  return staff.map((s) => {
    const todaySchedule = s.schedules.find((sch) => sch.dayOfWeek === todayIndex);
    const latestClockIn = s.clockIns[0];
    const isClockedIn = Boolean(latestClockIn && !latestClockIn.clockOutTime);

    const orderedIndices = [1, 2, 3, 4, 5, 6, 0];
    const schedulesMap = new Map(s.schedules.map((sch) => [sch.dayOfWeek, sch]));

    const schedules = orderedIndices.map((dayOfWeek) => {
      const sch = schedulesMap.get(dayOfWeek);
      return {
        dayOfWeek,
        dayName: DAY_NAMES[dayOfWeek],
        plannedStart: sch?.plannedStart || "09:30",
        plannedEnd: sch?.plannedEnd || "19:30",
        isActive: sch?.isActive ?? (dayOfWeek >= 2 && dayOfWeek <= 6),
      };
    });

    return {
      id: s.id,
      name: s.name,
      role: s.role,
      avatar: s.avatarUrl || "/images/artisans/avatar-default.webp",
      email: s.user?.email ?? "",
      phone: s.user?.phone ?? "",
      color: s.color,
      presenceToday: {
        plannedStart: todaySchedule?.plannedStart || "09:30",
        plannedEnd: todaySchedule?.plannedEnd || "19:30",
        clockedIn: isClockedIn,
        clockInTime: latestClockIn?.clockInTime
          ? latestClockIn.clockInTime.toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : undefined,
        totalLogged: "0h00",
      },
      active: s.isActive,
      isOwner: s.userId === s.venue.ownerId,
      permissions: s.permissions,
      account: !s.user ? "NONE" : isPendingAccount(s.user) ? "PENDING" : "ACTIVE",
      schedules,
    };
  });
}

export async function updateStaffMemberSettings(
  venueId: string,
  staffId: string,
  input: UpdateStaffScheduleInput
): Promise<FormattedStaffWithSchedules> {
  const staff = await db.staffMember.findFirst({
    where: { id: staffId, venueId, isActive: true },
  });
  if (!staff) throw new Error("Collaborateur introuvable.");

  await db.$transaction(async (tx) => {
    if (input.name || input.role || input.color) {
      await tx.staffMember.update({
        where: { id: staffId },
        data: {
          ...(input.name ? { name: input.name.trim() } : {}),
          ...(input.role ? { role: input.role.trim() } : {}),
          ...(input.color ? { color: input.color.trim() } : {}),
        },
      });
    }

    if (input.schedules && input.schedules.length > 0) {
      for (const sch of input.schedules) {
        await tx.staffSchedule.upsert({
          where: {
            staffId_dayOfWeek: {
              staffId,
              dayOfWeek: sch.dayOfWeek,
            },
          },
          create: {
            staffId,
            dayOfWeek: sch.dayOfWeek,
            plannedStart: sch.plannedStart,
            plannedEnd: sch.plannedEnd,
            isActive: sch.isActive,
          },
          update: {
            plannedStart: sch.plannedStart,
            plannedEnd: sch.plannedEnd,
            isActive: sch.isActive,
          },
        });
      }
    }
  });

  const all = await getTeamSettings(venueId);
  const found = all.find((s) => s.id === staffId);
  if (!found) throw new Error("Erreur lors de la mise à jour de l'équipe.");
  return found;
}

export async function createStaffMember(
  venueId: string,
  input: CreateStaffMemberInput
): Promise<FormattedStaffWithSchedules> {
  const created = await db.$transaction(async (tx) => {
    await lockPlanUsage(tx, venueId);
    await assertWithinPlanLimit(venueId, "staff", 1, tx);
    const staff = await tx.staffMember.create({
      data: {
        venueId,
        name: input.name.trim(),
        role: input.role.trim(),
        color: input.color || "#82385a",
        isActive: true,
      },
    });

    // Initialiser 7 plannings standard
    const defaultDays = [
      { dayOfWeek: 0, plannedStart: "10:00", plannedEnd: "18:00", isActive: false },
      { dayOfWeek: 1, plannedStart: "09:00", plannedEnd: "19:00", isActive: false },
      { dayOfWeek: 2, plannedStart: "09:30", plannedEnd: "19:30", isActive: true },
      { dayOfWeek: 3, plannedStart: "09:30", plannedEnd: "19:30", isActive: true },
      { dayOfWeek: 4, plannedStart: "09:30", plannedEnd: "20:00", isActive: true },
      { dayOfWeek: 5, plannedStart: "09:30", plannedEnd: "20:00", isActive: true },
      { dayOfWeek: 6, plannedStart: "09:00", plannedEnd: "19:00", isActive: true },
    ];

    for (const d of defaultDays) {
      await tx.staffSchedule.create({
        data: {
          staffId: staff.id,
          dayOfWeek: d.dayOfWeek,
          plannedStart: d.plannedStart,
          plannedEnd: d.plannedEnd,
          isActive: d.isActive,
        },
      });
    }

    return staff;
  });

  const all = await getTeamSettings(venueId);
  const found = all.find((s) => s.id === created.id);
  if (!found) throw new Error("Collaborateur non retrouvé après création.");
  return found;
}

// =============================================================================
// PARAMÈTRES CAISSE & NOTIFICATIONS
// =============================================================================

export interface FormattedCashSettings {
  acceptCard: boolean;
  acceptCash: boolean;
  acceptCheck: boolean;
  ticketFooter: string;
}

export async function getCashRegisterSettings(
  venueId: string
): Promise<FormattedCashSettings> {
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    select: { cashSettings: true },
  });

  const raw = venue?.cashSettings as Partial<FormattedCashSettings> | null;
  return {
    acceptCard: raw?.acceptCard ?? true,
    acceptCash: raw?.acceptCash ?? true,
    acceptCheck: raw?.acceptCheck ?? false,
    ticketFooter:
      raw?.ticketFooter ??
      "Merci de votre visite et de votre confiance. Prenez soin de vous !",
  };
}

export async function updateCashRegisterSettings(
  venueId: string,
  input: CashRegisterSettingsInput
): Promise<FormattedCashSettings> {
  const updated = await db.venue.update({
    where: { id: venueId },
    data: { cashSettings: input },
    select: { cashSettings: true },
  });

  const raw = updated.cashSettings as unknown as FormattedCashSettings;
  return raw;
}

export interface FormattedNotificationSettings {
  emailConfirmEnabled: boolean;
  sms24hEnabled: boolean;
  sms2hEnabled: boolean;
  smsTemplate: string;
}

export async function getNotificationSettings(
  venueId: string
): Promise<FormattedNotificationSettings> {
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    select: { notificationSettings: true },
  });

  const raw = venue?.notificationSettings as unknown as Partial<FormattedNotificationSettings> | null;
  return {
    emailConfirmEnabled: raw?.emailConfirmEnabled ?? true,
    sms24hEnabled: raw?.sms24hEnabled ?? true,
    sms2hEnabled: raw?.sms2hEnabled ?? false,
    smsTemplate:
      raw?.smsTemplate ??
      "Bonjour {client_name}, votre rendez-vous chez {venue_name} pour {service_name} est confirmé le {date} à {time}. En cas d'empêchement, vous pouvez modifier votre créneau ici : {link}",
  };
}

export async function updateNotificationSettings(
  venueId: string,
  input: NotificationSettingsInput
): Promise<FormattedNotificationSettings> {
  const updated = await db.venue.update({
    where: { id: venueId },
    data: { notificationSettings: input },
    select: { notificationSettings: true },
  });

  return updated.notificationSettings as unknown as FormattedNotificationSettings;
}
