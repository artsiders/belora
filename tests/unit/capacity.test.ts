import { describe, expect, it } from "vitest";
import { assignResources, movePause, overlaps, planItems, processingWindow, staffSpans } from "@/modules/availability/capacity";
import { serviceCapacitySchema } from "@/lib/validations/service.schema";

const at = (time: string) => new Date(`2030-01-08T${time}:00Z`);
const color = { durationMinutes: 90, processingTimeMinutes: 30, processingStartMinutes: null };
const cut = (durationMinutes = 30) => ({ durationMinutes, processingTimeMinutes: 0, processingStartMinutes: null });
const collide = (a: ReturnType<typeof planItems>, b: ReturnType<typeof planItems>, buffer = 0) =>
  overlaps(a.flatMap((i) => staffSpans(i, buffer)), b.flatMap((i) => staffSpans(i, buffer)));

describe("temps de pose", () => {
  it("se place au milieu, ou là où le salon l'a choisi", () => {
    expect(processingWindow(color)).toEqual({ start: 30, end: 60 });
    expect(processingWindow({ ...color, processingStartMinutes: 45 })).toEqual({ start: 45, end: 75 });
    expect(processingWindow({ ...color, processingStartMinutes: 80 })).toEqual({ start: 60, end: 90 });
  });

  it("est ignoré s'il est nul ou plus long que la prestation", () => {
    expect(processingWindow(cut())).toBeNull();
    expect(processingWindow({ ...color, processingTimeMinutes: 90 })).toBeNull();
  });

  it("laisse passer une coupe pendant la couleur, pas une coupe trop longue", () => {
    const booked = planItems([color], at("10:00"));
    expect(collide(booked, planItems([cut()], at("10:30")))).toBe(false);
    expect(collide(booked, planItems([cut(45)], at("10:30")))).toBe(true);
    expect(collide(booked, planItems([cut()], at("10:00")))).toBe(true);
    expect(collide(booked, planItems([cut()], at("11:00")))).toBe(true);
  });

  it("respecte aussi le battement du salon", () => {
    expect(collide(planItems([color], at("10:00")), planItems([cut()], at("10:30")), 10 * 60_000)).toBe(true);
    expect(collide(planItems([color], at("10:00")), planItems([cut(10)], at("10:40")), 10 * 60_000)).toBe(false);
  });

  it("suit un rendez-vous déplacé et disparaît s'il devient trop court", () => {
    const [item] = planItems([color], at("10:00"));
    expect(movePause(item, at("14:00"), at("15:30"))).toEqual({ pauseStart: at("14:30"), pauseEnd: at("15:00") });
    expect(movePause(item, at("14:00"), at("14:45"))).toEqual({ pauseStart: null, pauseEnd: null });
  });
});

describe("cabines", () => {
  const items = (allowed: string[][]) => planItems(allowed.map(() => cut()), at("10:00")).map((i, n) => ({ ...i, allowed: allowed[n] }));
  const busy = (from: string, to: string) => [{ start: at(from).getTime(), end: at(to).getTime() }];

  it("garde la même cabine d'une prestation à l'autre", () => {
    expect(assignResources(items([["b"], ["a", "b"], []]), new Map())).toEqual(["b", "b", null]);
  });

  it("prend une cabine libre, ou refuse s'il n'y en a plus", () => {
    expect(assignResources(items([["a", "b"]]), new Map([["a", busy("10:15", "11:00")]]))).toEqual(["b"]);
    expect(assignResources(items([["a"]]), new Map([["a", busy("10:15", "11:00")]]))).toBeNull();
  });
});

describe("réglages d'une prestation", () => {
  const base = { durationMinutes: 60, breakDurationMinutes: 20, breakStartMinutes: null };
  it("refuse une pose qui ne tient pas dans la prestation", () => {
    expect(serviceCapacitySchema.safeParse(base).success).toBe(true);
    expect(serviceCapacitySchema.safeParse({ ...base, breakDurationMinutes: 60 }).success).toBe(false);
    expect(serviceCapacitySchema.safeParse({ ...base, breakStartMinutes: 50 }).success).toBe(false);
  });
});
