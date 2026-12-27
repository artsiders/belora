import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { z } from "zod";
import net from "node:net";
import { db } from "@/lib/db";
import { authConfig } from "@/auth.config";
import { createBeloraAuthAdapter } from "@/lib/auth-adapter";
import { isTestIdentityFallbackAllowed } from "@/lib/test-identity";

const SEED_PASSWORD_VARIANTS = ["@Motdepass1", "Motdepass1", "@Motdepasse1", "Motdepasse1"];

// Désactivation de l'Happy Eyeballs IPv6 pour garantir la fiabilité des connexions OIDC Node.js
if (typeof net !== "undefined" && typeof (net as any).setDefaultAutoSelectFamily === "function") {
  (net as any).setDefaultAutoSelectFamily(false);
}

const googleClientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;

const credentialsSchema = z.object({
  email: z.string().email("Adresse e-mail invalide"),
  password: z.string().min(6, "Le mot de passe doit comporter au moins 6 caractères"),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: createBeloraAuthAdapter(db),
  providers: [
    ...(googleClientId && googleClientSecret
      ? [
          Google({
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        const normalizedEmail = email.toLowerCase().trim();

        const user = await db.user.findUnique({
          where: { email: normalizedEmail },
          include: {
            ownedVenues: {
              select: { id: true, slug: true },
              take: 1,
            },
            staffProfiles: {
              select: { id: true, venueId: true },
              take: 1,
            },
          },
        });

        if (!user || !user.passwordHash) {
          return null;
        }

        const isBcryptValid = await bcrypt.compare(password, user.passwordHash);

        // Variantes de mots de passe des comptes de démo : réservées aux tests automatisés,
        // jamais actives en développement ou en production.
        const acceptsSeedVariant =
          isTestIdentityFallbackAllowed() &&
          normalizedEmail.endsWith("@yopmail.com") &&
          SEED_PASSWORD_VARIANTS.includes(password.trim());
        const isPasswordValid = isBcryptValid || acceptsSeedVariant;
        if (!isPasswordValid) {
          return null;
        }

        // Détermination du venueId et staffId si utilisateur Pro
        let venueId: string | null = null;
        let venueSlug: string | null = null;
        let staffId: string | null = null;

        if (user.ownedVenues.length > 0) {
          venueId = user.ownedVenues[0].id;
          venueSlug = user.ownedVenues[0].slug;
        } else if (user.staffProfiles.length > 0) {
          venueId = user.staffProfiles[0].venueId;
          staffId = user.staffProfiles[0].id;
        }

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`.trim(),
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          role: user.role,
          image: user.image,
          venueId,
          venueSlug,
          staffId,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.firstName = user.firstName;
        token.lastName = user.lastName;
        token.phone = user.phone;
        token.venueId = user.venueId;
        token.venueSlug = user.venueSlug;
        token.staffId = user.staffId;
      }

      // Synchronisation approfondie pour OAuth (ex: Google) ou si les métadonnées Pro ne sont pas chargées
      if (token.id && (!token.role || !token.firstName || (!token.venueId && !token.staffId))) {
        try {
          const dbUser = await db.user.findUnique({
            where: { id: token.id as string },
            select: {
              role: true,
              firstName: true,
              lastName: true,
              phone: true,
              ownedVenues: {
                select: { id: true, slug: true },
                take: 1,
              },
              staffProfiles: {
                select: { id: true, venueId: true },
                take: 1,
              },
            },
          });

          if (dbUser) {
            token.role = dbUser.role;
            if (!token.firstName) token.firstName = dbUser.firstName;
            if (!token.lastName) token.lastName = dbUser.lastName;
            if (!token.phone) token.phone = dbUser.phone;

            if (dbUser.ownedVenues.length > 0) {
              token.venueId = dbUser.ownedVenues[0].id;
              token.venueSlug = dbUser.ownedVenues[0].slug;
            } else if (dbUser.staffProfiles.length > 0) {
              token.venueId = dbUser.staffProfiles[0].venueId;
              token.staffId = dbUser.staffProfiles[0].id;
            }
          }
        } catch {
          // Tolérance aux pannes réseau ou indisponibilité temporaire
        }
      }

      // Mise à jour demandée par le navigateur : tout est relu en base, jamais repris de sa requête (rôle compris)
      if (trigger === "update" && token.id) {
        const fresh = await db.user.findUnique({ where: { id: token.id as string }, select: { firstName: true, lastName: true, phone: true } });
        if (fresh) token = { ...token, ...fresh, name: `${fresh.firstName} ${fresh.lastName}`.trim() };
      }

      return token;
    },
  },
});
