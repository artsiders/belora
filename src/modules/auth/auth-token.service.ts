import crypto from "node:crypto";
import { AuthTokenType } from "@prisma/client";
import { db } from "@/lib/db";

/** Durée de validité de chaque type de lien. */
export const TOKEN_TTL_MINUTES: Record<AuthTokenType, number> = {
  EMAIL_VERIFICATION: 48 * 60,
  PASSWORD_RESET: 60,
  PRO_INVITATION: 7 * 24 * 60,
};

/** Nombre maximal de liens d'un même type envoyés à un compte par heure (anti-abus). */
const MAX_TOKENS_PER_HOUR = 3;

export class TokenRateLimitError extends Error {
  status = 429;
  constructor() {
    super("Trop de demandes. Réessayez dans quelques minutes.");
  }
}

export class InvalidTokenError extends Error {
  status = 400;
  constructor(message = "Ce lien est invalide ou a expiré. Faites une nouvelle demande.") {
    super(message);
  }
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/**
 * Crée un jeton à usage unique et renvoie sa valeur brute (à mettre dans le lien e-mail).
 * Les jetons précédents du même type, non utilisés, sont invalidés.
 */
export async function issueAuthToken(
  userId: string,
  type: AuthTokenType,
  opts: { enforceRateLimit?: boolean } = {}
): Promise<{ token: string; expiresAt: Date }> {
  if (opts.enforceRateLimit) {
    const recent = await db.authToken.count({
      where: { userId, type, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= MAX_TOKENS_PER_HOUR) throw new TokenRateLimitError();
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES[type] * 60_000);
  const now = new Date();

  await db.$transaction([
    db.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: now } }),
    db.authToken.create({ data: { userId, type, tokenHash: hashToken(token), expiresAt } }),
  ]);

  return { token, expiresAt };
}

/** Vérifie un jeton sans le consommer (pour afficher la page du lien). */
export async function peekAuthToken(raw: string, types: AuthTokenType[]) {
  const record = await db.authToken.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: { user: { select: { id: true, email: true, firstName: true } } },
  });
  if (!record || !types.includes(record.type) || record.usedAt || record.expiresAt < new Date()) return null;
  return record;
}

/**
 * Consomme un jeton de façon atomique : un même lien ne peut servir qu'une fois,
 * même en cas de double clic ou de requêtes simultanées.
 */
export async function consumeAuthToken(raw: string, types: AuthTokenType[]) {
  const record = await peekAuthToken(raw, types);
  if (!record) throw new InvalidTokenError();

  const { count } = await db.authToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw new InvalidTokenError();
  return record;
}
