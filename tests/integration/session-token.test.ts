import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { refreshSessionToken } from "@/lib/session-token";
import { getAdminUserCounts } from "@/modules/admin/admin.service";

describe("Session relue en base", () => {
  const email = "session.test@prestalinea.test";
  let id: string;

  beforeAll(async () => {
    await db.user.deleteMany({ where: { email } });
    id = (await db.user.create({ data: { email, firstName: "Ana", lastName: "Test", role: Role.CUSTOMER } })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email } });
  });

  it("reprend le rôle de la base, pas celui du jeton", async () => {
    const token = await refreshSessionToken({ id, role: Role.ADMIN, firstName: "Ana" });
    expect(token?.role).toBe(Role.CUSTOMER);
  });

  it("compte les comptes par rôle sur toute la plateforme", async () => {
    const counts = await getAdminUserCounts();
    expect(counts.total).toBe(counts.customers + counts.pros + counts.admins);
    expect(counts.customers).toBeGreaterThan(0);
  });

  it("ferme la session d'un compte supprimé", async () => {
    await db.user.delete({ where: { id } });
    expect(await refreshSessionToken({ id, role: Role.CUSTOMER })).toBeNull();
  });
});
