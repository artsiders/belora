/** Icônes proposées pour un métier — module pur ; les dessins sont dans components/activities/activity-icon. */
export const ACTIVITY_ICONS = {
  scissors: "Ciseaux",
  lotus: "Fleur de lotus",
  polish: "Vernis",
  mustache: "Moustache",
  leaf: "Feuille",
  drop: "Goutte d'huile",
  brush: "Pinceau",
  eye: "Regard",
  hand: "Main",
  pen: "Aiguille",
  heart: "Cœur",
  health: "Stéthoscope",
  spine: "Mouvement",
  sun: "Soleil",
  home: "Maison",
  store: "Boutique",
} as const;

export type ActivityIconId = keyof typeof ACTIVITY_ICONS;
export const ACTIVITY_ICON_IDS = Object.keys(ACTIVITY_ICONS) as [ActivityIconId, ...ActivityIconId[]];

const BY_SLUG: Record<string, ActivityIconId> = { hair: "scissors", facial: "lotus", nails: "polish", barber: "mustache", massage: "drop", wellness: "leaf" };

/** Icône choisie dans l'administration, sinon celle du métier d'origine. */
export function activityIcon({ slug, icon }: { slug: string; icon?: string | null }): ActivityIconId {
  return icon && icon in ACTIVITY_ICONS ? (icon as ActivityIconId) : BY_SLUG[slug] ?? "store";
}
