import type { ProductOrderStatus } from "@prisma/client";
import type { StockHint } from "./rules";

export const euros = (cents: number) => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function formatDay(iso: string, timeZone = "Europe/Paris") {
  return new Intl.DateTimeFormat("fr-FR", { timeZone, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
}

export function formatDayTime(iso: string, timeZone = "Europe/Paris") {
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return `${formatDay(iso, timeZone)} à ${time.replace(":", "h")}`;
}

export function formatHours(hours: number): string {
  if (hours === 0) return "tout de suite";
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return `${days} jour${days > 1 ? "s" : ""}${rest ? ` et ${rest} h` : ""}`;
}

export const ORDER_STATUS: Record<ProductOrderStatus, { label: string; className: string }> = {
  PENDING: { label: "À confirmer", className: "text-amber-800" },
  CONFIRMED: { label: "En préparation", className: "text-neutral-800" },
  READY: { label: "Prête", className: "text-emerald-800" },
  COLLECTED: { label: "Remise", className: "text-neutral-500" },
  CANCELLED: { label: "Annulée", className: "text-rose-700" },
  EXPIRED: { label: "Non retirée", className: "text-rose-700" },
};

export function hintLabel(hint: StockHint): string | null {
  if (!hint) return null;
  if (hint.kind === "SOLD_OUT") return "Indisponible";
  return hint.kind === "LOW" ? `Plus que ${hint.left}` : `${hint.left} en stock`;
}
