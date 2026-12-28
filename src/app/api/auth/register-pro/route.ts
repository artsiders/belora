import { UNLOCATED, locateVenue } from "@/modules/venues/geocoding.service";
import { NextResponse } from "next/server";
import { runAfterResponse } from "@/lib/after-response";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { Role, VenueStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { passwordSchema } from "@/lib/validations/auth.schema";
import { sendEmailVerification } from "@/modules/auth/auth.service";
import { ActivityError, resolveSelectedActivity } from "@/modules/activities/activity.service";
import { resolveSignupPlan } from "@/modules/billing/plan.service";
import { startTrial } from "@/modules/billing/subscription.service";

const registerProSchema = z.object({
  email: z.string().email("Veuillez saisir une adresse e-mail professionnelle valide"),
  password: passwordSchema,
  venueName: z.string().trim().min(2, "Le nom de l'établissement doit comporter au moins 2 caractères").max(80, "Nom de l'établissement : 80 caractères maximum"),
  // Demandés plus tard, dans l'espace pro. Sans eux, le salon reste en brouillon.
  firstName: z.string().min(2, "Le prénom doit comporter au moins 2 caractères").optional(),
  lastName: z.string().min(2, "Le nom doit comporter au moins 2 caractères").optional(),
  phone: z.string().min(8, "Numéro de téléphone requis").optional(),
  venueAddress: z.string().min(5, "L'adresse de l'établissement est requise").optional(),
  venueCity: z.string().min(2, "La ville est requise").optional(),
  venuePostalCode: z.string().min(4, "Le code postal est requis").optional(),
  tagline: z.string().optional(),
  activityId: z.string().max(40).optional(),
  planSlug: z.string().max(40).optional(),
  billingInterval: z.enum(["MONTHLY", "ANNUAL"]).optional(),
});

function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "etablissement";
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = registerProSchema.safeParse(body);

    if (!result.success) {
      const firstError = result.error.issues[0]?.message || "Données d'inscription professionnelle invalides";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const {
      email,
      password,
      firstName = "",
      lastName = "",
      phone = "",
      venueName,
      venueAddress = "",
      venueCity = "",
      venuePostalCode = "",
      tagline,
      activityId,
      planSlug,
      billingInterval,
    } = result.data;

    const isComplete = Boolean(firstName && lastName && phone && venueAddress && venueCity && venuePostalCode);

    // Forfait choisi sur la page tarifs (ou forfait par défaut défini par l'équipe Prestalinea)
    const plan = await resolveSignupPlan(planSlug);
    const activity = await resolveSelectedActivity(activityId);

    const normalizedEmail = email.toLowerCase().trim();

    // Vérifier l'unicité du compte
    const existingUser = await db.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse e-mail" },
        { status: 409 }
      );
    }

    // Déterminer un slug unique pour le salon
    let baseSlug = generateSlug(venueName);
    let uniqueSlug = baseSlug;
    let counter = 1;
    while (await db.venue.findUnique({ where: { slug: uniqueSlug } })) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Transaction atomique : création du gérant, du salon, des horaires et du collaborateur gérant
    const newPro = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim() || null,
          role: Role.PRO,
        },
      });

      const venue = await tx.venue.create({
        data: {
          slug: uniqueSlug,
          name: venueName.trim(),
          tagline: tagline?.trim() || null,
          address: isComplete ? venueAddress.trim() : "", // vide : fiche à compléter (voir onboarding.service)
          city: venueCity.trim(),
          postalCode: venuePostalCode.trim(),
          countryCode: "FR",
          ...UNLOCATED,
          phone: phone.trim() || null,
          email: normalizedEmail,
          currency: "EUR",
          timezone: "Europe/Paris",
          status: !isComplete ? VenueStatus.DRAFT : activity?.requiresApproval ? VenueStatus.PENDING_VALIDATION : VenueStatus.PUBLISHED,
          activityId: activity?.id,
          ownerId: user.id,
        },
      });

      // Horaires d'ouverture standards (Mardi au Samedi)
      const openingHours = [
        { dayOfWeek: 0, openTime: "10:00", closeTime: "18:00", isOpen: false },
        { dayOfWeek: 1, openTime: "09:00", closeTime: "19:00", isOpen: false },
        { dayOfWeek: 2, openTime: "09:30", closeTime: "19:30", isOpen: true },
        { dayOfWeek: 3, openTime: "09:30", closeTime: "19:30", isOpen: true },
        { dayOfWeek: 4, openTime: "09:30", closeTime: "20:00", isOpen: true },
        { dayOfWeek: 5, openTime: "09:30", closeTime: "20:00", isOpen: true },
        { dayOfWeek: 6, openTime: "09:00", closeTime: "19:00", isOpen: true },
      ];

      for (const h of openingHours) {
        await tx.venueOpeningHour.create({
          data: {
            venueId: venue.id,
            ...h,
          },
        });
      }

      // Collaborateur principal (Gérant)
      const staff = await tx.staffMember.create({
        data: {
          venueId: venue.id,
          userId: user.id,
          name: `${firstName} ${lastName}`.trim() || venueName,
          role: "Gérant(e) & Artisan",
          color: "#82385a", // Figue
          isActive: true,
        },
      });

      // Planning du gérant (Mardi à Samedi)
      for (let day = 2; day <= 6; day++) {
        await tx.staffSchedule.create({
          data: {
            staffId: staff.id,
            dayOfWeek: day,
            plannedStart: "09:30",
            plannedEnd: "19:30",
            breakStart: "13:00",
            breakEnd: "14:00",
            isActive: true,
          },
        });
      }

      // Essai gratuit sur le forfait choisi
      if (plan) {
        await startTrial(tx, { venueId: venue.id, plan, interval: billingInterval ?? "MONTHLY" });
      }

      return { user, venue, staff };
    });

    // Bienvenue + lien de confirmation de l'adresse, envoyé après la réponse.
    runAfterResponse(() => sendEmailVerification(newPro.user.id));
    if (isComplete) await locateVenue(newPro.venue.id);

    return NextResponse.json(
      {
        success: true,
        message: "Établissement et compte professionnel créés avec succès",
        user: {
          id: newPro.user.id,
          email: newPro.user.email,
          role: newPro.user.role,
          venueId: newPro.venue.id,
          venueSlug: newPro.venue.slug,
          staffId: newPro.staff.id,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof ActivityError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Register Pro error:", err);
    return NextResponse.json(
      { error: "Une erreur est survenue lors de l'enregistrement de l'établissement. Veuillez réessayer." },
      { status: 500 }
    );
  }
}
