import { describe, expect, it } from "vitest";
import { fillRate, mergeSpans, withoutBreak } from "@/modules/stats/fill";
import { daysInMonth, monthDays, monthLabel, niceCeiling, shiftMonth } from "@/modules/stats/period";

describe("Statistiques : périodes", () => {
  it("change de mois et d'année", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(daysInMonth("2028-02")).toBe(29);
    expect(monthDays("2026-06", 2)).toEqual(["2026-06-01", "2026-06-02"]);
    expect(monthLabel("2026-08")).toBe("août 2026");
  });
  it("arrondit le haut de l'axe", () => {
    expect([0, 100, 4900, 7300, 21000, 99900].map(niceCeiling)).toEqual([1, 100, 5000, 8000, 30000, 100000]);
  });
});

describe("Statistiques : remplissage", () => {
  it("réunit les rendez-vous qui se chevauchent et ignore le hors-horaire", () => {
    expect(mergeSpans([{ start: 5, end: 8 }, { start: 0, end: 6 }, { start: 9, end: 10 }])).toEqual([{ start: 0, end: 8 }, { start: 9, end: 10 }]);
    expect(withoutBreak({ start: 0, end: 10 }, { start: 4, end: 6 })).toEqual([{ start: 0, end: 4 }, { start: 6, end: 10 }]);
    expect(fillRate([{ start: 0, end: 4 }, { start: 6, end: 10 }], [{ start: 2, end: 7 }, { start: 9, end: 20 }])).toBe(0.5);
    expect(fillRate([], [{ start: 0, end: 5 }])).toBeNull();
  });
});
