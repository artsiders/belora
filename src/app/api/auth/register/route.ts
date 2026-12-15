import { NextResponse } from "next/server";
import { runAfterResponse } from "@/lib/after-response";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { passwordSchema } from "@/lib/validations/auth.schema";
import { sendEmailVerification } from "@/modules/auth/auth.service";

const registerSchema = z.object({
  email: z.string().email("Veuillez saisir une adresse e-mail valide"),
  password: passwordSchema,
  firstName: z.string().min(2, "Le prénom doit comporter au moins 2 caractères"),
  lastName: z.string().min(2, "Le nom doit comporter au moins 2 caractères"),
  phone: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = registerSchema.safeParse(body);

    if (!result.success) {
      const firstError = result.error.issues[0]?.message || "Données d'inscription invalides";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { email, password, firstName, lastName, phone } = result.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Vérifier l'unicité de l'e-mail
    const existingUser = await db.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse e-mail" },
        { status: 409 }
      );
    }

    // Hachage sécurisé du mot de passe
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await db.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone?.trim() || null,
        role: Role.CUSTOMER,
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

    // E-mail de bienvenue avec lien de confirmation, envoyé après la réponse.
    runAfterResponse(() => sendEmailVerification(newUser.id));

    return NextResponse.json(
      {
        success: true,
        message: "Compte créé avec succès",
        user: newUser,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Une erreur est survenue lors de la création du compte. Veuillez réessayer." },
      { status: 500 }
    );
  }
}
