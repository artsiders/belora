/** Un même numéro peut être écrit avec ou sans espaces, avec des points, ou en +33. */

/** Forme unique d'un numéro, pour comparer deux écritures. */
export function phoneKey(phone: string): string {
  const compact = phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  return compact.replace(/^(\+33|0033|33(?=0?[1-9]\d{8}$))0?/, "0");
}

/** « 0612345678 » → « 06 12 34 56 78 » ; un numéro étranger garde son écriture. */
export function formatPhone(phone: string): string {
  const key = phoneKey(phone);
  return /^0\d{9}$/.test(key) ? key.replace(/(\d{2})(?=\d)/g, "$1 ") : phone.trim();
}

/** Écritures possibles d'un numéro, pour le chercher en base. */
export function phoneVariants(phone: string): string[] {
  const key = phoneKey(phone);
  const variants = [phone.trim(), key];
  if (/^0\d{9}$/.test(key)) {
    const spaced = formatPhone(key);
    variants.push(spaced, spaced.replaceAll(" ", "."), spaced.replaceAll(" ", "-"), `+33${key.slice(1)}`, `+33 ${spaced.slice(1)}`);
  }
  return [...new Set(variants)].filter(Boolean);
}
