import { describe, expect, it } from "vitest";
import { authConfig } from "@/auth.config";

const access = (path: string, role?: string) =>
  authConfig.callbacks!.authorized!({
    auth: role ? { user: { role } } : null,
    request: { nextUrl: new URL(path, "http://localhost") },
  } as unknown as Parameters<NonNullable<NonNullable<typeof authConfig.callbacks>["authorized"]>>[0]);

describe("Accès aux pages", () => {
  it.each(["/", "/products", "/pro", "/pro/join", "/search"])("laisse %s ouverte aux visiteurs", (path) => {
    expect(access(path)).toBe(true);
  });

  it("réserve l'espace pro aux professionnels", () => {
    expect(access("/pro/agenda")).toBe(false);
    expect(access("/pro/orders", "CLIENT")).toBe(false);
    expect(access("/pro/agenda", "PRO")).toBe(true);
  });

  it("réserve l'administration aux administrateurs", () => {
    expect(access("/admin/home")).toBe(false);
    expect(access("/admin/home", "PRO")).toBe(false);
    expect(access("/admin/home", "ADMIN")).toBe(true);
  });
});
