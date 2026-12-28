/** Mois et jours locaux, sous forme de texte ("2026-12", "2026-12-28") : fonctions pures. */

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const pad = (n: number) => String(n).padStart(2, "0");

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Jours du 1er au `last` inclus. */
export function monthDays(month: string, last = daysInMonth(month)): string[] {
  return Array.from({ length: last }, (_, i) => `${month}-${pad(i + 1)}`);
}

/** "décembre 2026" */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${month}-01T12:00:00Z`));
}

/** Haut de l'axe : la plus petite valeur ronde, facile à couper en deux, qui couvre le maximum. */
export function niceCeiling(max: number): number {
  if (max <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= max) ?? 10) * unit;
}
