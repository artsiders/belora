import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { firstSettingsPage, hasAccess, ownAgendaOnly, pageNeed, type VenueAccess } from "@/modules/pro/access";

const member = (...permissions: VenueAccess["permissions"]): VenueAccess => ({ isManager: false, permissions, staffId: "s1" });
const manager: VenueAccess = { isManager: true, permissions: [], staffId: null };

/** Ouvertes à toute l'équipe : la route limite elle-même les données ou l'action. Toute autre route doit exiger un accès. */
const OPEN = new Set([
  "appointments GET", "appointments POST", "appointments/[id] GET", "appointments/[id] PATCH", "appointments/[id] DELETE",
  "notifications GET", "notifications PATCH", "resources GET", "services GET", "staff GET", "staff/clock-in POST", "staff/presence PATCH",
  "venues GET", "venues POST",
]);

describe("Accès des collaborateurs", () => {
  it("chaque route de l'espace pro exige un accès, sauf celles ouvertes à l'équipe", () => {
    const root = join(process.cwd(), "src/app/api/pro");
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
    const unguarded = files.flatMap((file) =>
      readFileSync(join(root, file), "utf8")
        .split(/(?=export async function (?:GET|POST|PUT|PATCH|DELETE)\b)/)
        .slice(1)
        .filter((body) => !/getProVenueContext\(\w+, |getOwnedVenue\(/.test(body))
        .map((body) => `${file.replace("/route.ts", "")} ${body.match(/function (\w+)/)![1]}`)
    );
    expect(files.length).toBeGreaterThan(30);
    expect(new Set(unguarded)).toEqual(OPEN);
  });

  it("ouvre tout au gérant, et au collaborateur seulement ce qui est coché", () => {
    expect(hasAccess(manager, "MANAGER")).toBe(true);
    expect(hasAccess(member("CHECKOUT"), ["SHOP", "CHECKOUT"])).toBe(true);
    expect(hasAccess(member("CHECKOUT"), "CLIENTS")).toBe(false);
    expect(hasAccess(member("SETTINGS"), "MANAGER")).toBe(false);
    expect(ownAgendaOnly(member())).toBe("s1");
    expect(ownAgendaOnly(member("TEAM_AGENDA"))).toBeUndefined();
    expect(ownAgendaOnly(manager)).toBeUndefined();
  });

  it("relie chaque page à son accès", () => {
    expect(pageNeed("/pro/agenda")).toBeNull();
    expect(pageNeed("/pro/checkout")).toBe("CHECKOUT");
    expect(pageNeed("/pro/settings/subscription/checkout")).toBe("MANAGER");
    expect(pageNeed("/pro/settings")).toBe("SERVICES");
    expect(firstSettingsPage(member("SHOP"))).toBe("/pro/settings/products");
    expect(firstSettingsPage(member("CHECKOUT"))).toBeNull();
  });
});
