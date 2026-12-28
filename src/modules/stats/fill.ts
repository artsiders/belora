import type { Span } from "@/modules/availability/capacity";

/** Réunit les plages qui se touchent ou se chevauchent. */
export function mergeSpans(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else if (s.end > s.start) merged.push({ ...s });
  }
  return merged;
}

/** Retire une pause d'une plage de travail. */
export function withoutBreak(span: Span, pause: Span | null): Span[] {
  if (!pause || pause.end <= span.start || pause.start >= span.end) return [span];
  return [
    { start: span.start, end: pause.start },
    { start: pause.end, end: span.end },
  ].filter((s) => s.end > s.start);
}

export const totalLength = (spans: Span[]) => spans.reduce((sum, s) => sum + s.end - s.start, 0);

/** Part du temps de travail passée avec des clients, de 0 à 1 ; null sans horaire prévu. Le hors-horaire ne compte pas. */
export function fillRate(working: Span[], busy: Span[]): number | null {
  const available = totalLength(working);
  if (available <= 0) return null;
  const taken = mergeSpans(busy);
  const used = working.reduce(
    (sum, w) => sum + taken.reduce((acc, b) => acc + Math.max(0, Math.min(w.end, b.end) - Math.max(w.start, b.start)), 0),
    0,
  );
  return used / available;
}
