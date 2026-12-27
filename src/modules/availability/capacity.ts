/**
 * Qui et quoi est occupé, et quand — fonctions pures, partagées par le calcul des créneaux,
 * la réservation en ligne et l'agenda du salon. Toutes les bornes sont en millisecondes.
 */

const MINUTE = 60_000;

export interface Span {
  start: number;
  end: number;
}

export interface TimedService {
  durationMinutes: number;
  processingTimeMinutes: number;
  /** Début de la pose après l'arrivée ; null = au milieu de la prestation. */
  processingStartMinutes: number | null;
}

export interface BookedItem {
  startTime: Date;
  endTime: Date;
  pauseStart: Date | null;
  pauseEnd: Date | null;
}

export interface PlannedItem<S extends TimedService> extends BookedItem {
  service: S;
}

/** Temps de pose, en minutes depuis le début de la prestation. */
export function processingWindow(s: TimedService): Span | null {
  const length = s.processingTimeMinutes;
  if (length <= 0 || length >= s.durationMinutes) return null;
  const latest = s.durationMinutes - length;
  const start = Math.min(latest, s.processingStartMinutes ?? Math.round(latest / 2 / 5) * 5);
  return { start, end: start + length };
}

/** Enchaîne les prestations l'une après l'autre, dans l'ordre donné. */
export function planItems<S extends TimedService>(services: S[], start: Date): PlannedItem<S>[] {
  let cursor = start.getTime();
  return services.map((service) => {
    const from = cursor;
    cursor += service.durationMinutes * MINUTE;
    const pause = processingWindow(service);
    return {
      service,
      startTime: new Date(from),
      endTime: new Date(cursor),
      pauseStart: pause && new Date(from + pause.start * MINUTE),
      pauseEnd: pause && new Date(from + pause.end * MINUTE),
    };
  });
}

/** Moments où le collaborateur est pris ; le battement s'ajoute après chacun. */
export function staffSpans(item: BookedItem, bufferMs = 0): Span[] {
  const start = item.startTime.getTime();
  const end = item.endTime.getTime() + bufferMs;
  if (!item.pauseStart || !item.pauseEnd) return [{ start, end }];
  return [
    { start, end: item.pauseStart.getTime() + bufferMs },
    { start: item.pauseEnd.getTime(), end },
  ].filter((s) => s.end > s.start);
}

/** La cabine ou le poste reste pris pendant la pose : le client y est installé. */
export function resourceSpan(item: BookedItem, bufferMs = 0): Span {
  return { start: item.startTime.getTime(), end: item.endTime.getTime() + bufferMs };
}

export function overlaps(a: Span[], b: Span[]): boolean {
  return a.some((x) => b.some((y) => x.start < y.end && y.start < x.end));
}

/** Pose d'un rendez-vous déplacé ou raccourci : elle suit le début, ou disparaît si elle n'y tient plus. */
export function movePause(item: BookedItem, startTime: Date, endTime: Date): Pick<BookedItem, "pauseStart" | "pauseEnd"> {
  const none = { pauseStart: null, pauseEnd: null };
  if (!item.pauseStart || !item.pauseEnd) return none;
  const delta = startTime.getTime() - item.startTime.getTime();
  const pauseEnd = new Date(item.pauseEnd.getTime() + delta);
  return pauseEnd > endTime ? none : { pauseStart: new Date(item.pauseStart.getTime() + delta), pauseEnd };
}

/**
 * Attribue une cabine libre à chaque prestation qui en demande une, en gardant la même si possible.
 * null si l'une d'elles n'en trouve pas.
 */
export function assignResources(
  items: (BookedItem & { allowed: string[] })[],
  busy: Map<string, Span[]>,
  bufferMs = 0,
): (string | null)[] | null {
  let previous: string | null = null;
  const result: (string | null)[] = [];
  for (const item of items) {
    if (item.allowed.length === 0) {
      result.push(null);
      continue;
    }
    const isFree = (id: string) => !overlaps([resourceSpan(item, bufferMs)], busy.get(id) ?? []);
    const chosen: string | undefined =
      previous && item.allowed.includes(previous) && isFree(previous) ? previous : item.allowed.find(isFree);
    if (!chosen) return null;
    previous = chosen;
    result.push(chosen);
  }
  return result;
}
