import { describe, it, expect, beforeAll, afterAll } from "vitest";
import bcrypt from "bcryptjs";
import { AuthTokenType } from "@prisma/client";
import { db } from "@/lib/db";
import { issueAuthToken } from "@/modules/auth/auth-token.service";
import { POST as forgotRoute } from "@/app/api/auth/forgot-password/route";
import { GET as checkTokenRoute, POST as resetRoute } from "@/app/api/auth/reset-password/route";
import { POST as verifyRoute } from "@/app/api/auth/verify-email/route";

const email = "reset.flow@test-prestalinea.fr";
const json = (url: string, body: unknown) =>
  new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("Mot de passe oublié et vérification d'e-mail", () => {
  let userId: string;

  beforeAll(async () => {
    await db.user.deleteMany({ where: { email } });
    const user = await db.user.create({
      data: { email, firstName: "Reset", lastName: "Flow", passwordHash: await bcrypt.hash("Ancien123", 4) },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email } });
  });

  it("répond pareil pour un compte inconnu (pas d'énumération)", async () => {
    const known = await forgotRoute(json("http://localhost/api/auth/forgot-password", { email }));
    const unknown = await forgotRoute(json("http://localhost/api/auth/forgot-password", { email: "inconnu@test-prestalinea.fr" }));
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toEqual(await known.json());
  });

  it("change le mot de passe, une seule fois, et confirme l'e-mail", async () => {
    const { token } = await issueAuthToken(userId, AuthTokenType.PASSWORD_RESET);

    const check = await checkTokenRoute(new Request(`http://localhost/api/auth/reset-password?token=${token}`));
    expect(check.status).toBe(200);
    expect((await check.json()).email).toBe(email);

    const res = await resetRoute(json("http://localhost/api/auth/reset-password", { token, password: "Nouveau123" }));
    expect(res.status).toBe(200);

    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(await bcrypt.compare("Nouveau123", user.passwordHash!)).toBe(true);
    expect(user.emailVerified).not.toBeNull();

    const replay = await resetRoute(json("http://localhost/api/auth/reset-password", { token, password: "Encore123" }));
    expect(replay.status).toBe(400);
  });

  it("un nouveau lien invalide le précédent", async () => {
    const first = await issueAuthToken(userId, AuthTokenType.PASSWORD_RESET);
    await issueAuthToken(userId, AuthTokenType.PASSWORD_RESET);
    const res = await resetRoute(json("http://localhost/api/auth/reset-password", { token: first.token, password: "Nouveau456" }));
    expect(res.status).toBe(400);
  });

  it("refuse un mot de passe trop faible", async () => {
    const { token } = await issueAuthToken(userId, AuthTokenType.PASSWORD_RESET);
    const res = await resetRoute(json("http://localhost/api/auth/reset-password", { token, password: "faible" }));
    expect(res.status).toBe(400);
  });

  it("confirme l'adresse e-mail avec le lien de vérification", async () => {
    await db.user.update({ where: { id: userId }, data: { emailVerified: null } });
    const { token } = await issueAuthToken(userId, AuthTokenType.EMAIL_VERIFICATION);
    const res = await verifyRoute(json("http://localhost/api/auth/verify-email", { token }));
    expect(res.status).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).emailVerified).not.toBeNull();
  });
});
