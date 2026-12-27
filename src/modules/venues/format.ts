import type { NextSlot } from "./venue-summary";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Demain, 10h00 » — jours comptés à Paris. */
export function slotLabel({ date, time }: NextSlot, now = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  const day =
    days === 0 ? "Aujourd'hui" : days === 1 ? "Demain" : new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date));
  return `${capitalize(day)}, ${time.replace(":", "h")}`;
}

export const ratingLabel = (rating: number) => rating.toFixed(1).replace(".", ",");
export const wholeEuros = (cents: number) => `${Math.round(cents / 100)} €`;
export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
