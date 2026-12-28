import type { Activity } from "@prisma/client";
import { db } from "@/lib/db";
import type { ActivityInput } from "@/lib/validations/activity.schema";
import { activityIcon, type ActivityIconId } from "./icons";
import { DEFAULT_SERVICE_VAT_BPS } from "./vat";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { HEALTH_ACTIVITY_RULES } from "@/modules/health/health";

/** Erreur métier affichable telle quelle. */
export class ActivityError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Liste de départ, créée au premier accès ; tout est ensuite modifiable dans l'administration. */
const INITIAL = [
  { slug: "hair", name: "Coiffure" },
  { slug: "facial", name: "Soins du visage" },
  { slug: "barber", name: "Barbier" },
  { slug: "massage", name: "Massage et spa" },
  { slug: "nails", name: "Onglerie" },
  { slug: "wellness", name: "Bien-être" },
].map((a, order) => ({ ...a, order }));

const ORDER_BY = [{ order: "asc" as const }, { name: "asc" as const }];

async function allActivities() {
  const query = () => db.activity.findMany({ orderBy: ORDER_BY, include: { _count: { select: { venues: true } } } });
  const rows = await query();
  if (rows.length > 0) return rows;
  await db.activity.createMany({ data: INITIAL, skipDuplicates: true });
  return query();
}

export type AdminActivity = Omit<Activity, "createdAt" | "updatedAt"> & { venueCount: number };

export async function listAdminActivities() {
  const [rows, unassigned, setting] = await Promise.all([allActivities(), db.venue.count({ where: { activityId: null } }), getPlatformSettings()]);
  const activities: AdminActivity[] = rows.map(({ _count, createdAt: _c, updatedAt: _u, ...a }) => ({ ...a, venueCount: _count.venues }));
  return { activities, unassigned, healthEnabled: setting.healthEnabled };
}

export interface PublicActivity {
  id: string;
  slug: string;
  name: string;
  icon: ActivityIconId;
  vatRateBps: number;
  requiresApproval: boolean;
  isHealth: boolean;
}

export async function listPublicActivities(): Promise<PublicActivity[]> {
  const [rows, { healthEnabled }] = await Promise.all([allActivities(), getPlatformSettings()]);
  return rows
    .filter((a) => a.isActive && (healthEnabled || !a.isHealth))
    .map(({ id, slug, name, icon, vatRateBps, requiresApproval, isHealth }) => ({ id, slug, name, icon: activityIcon({ slug, icon }), vatRateBps, requiresApproval, isHealth }));
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "metier"
  );
}

async function assertNameFree(name: string, exceptId?: string) {
  const same = await db.activity.findFirst({ where: { name: { equals: name, mode: "insensitive" }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (same) throw new ActivityError(`Le métier « ${same.name} » existe déjà.`, 409);
}

/** Un métier de santé garde ses règles, même si l'appel en envoie d'autres. */
const withHealthRules = (input: ActivityInput): ActivityInput => (input.isHealth ? { ...input, ...HEALTH_ACTIVITY_RULES } : input);

export async function setHealthEnabled(enabled: boolean) {
  const { id } = await getPlatformSettings();
  await db.platformSetting.update({ where: { id }, data: { healthEnabled: enabled } });
}

export async function createActivity(input: ActivityInput) {
  await assertNameFree(input.name);
  const base = slugify(input.name);
  let slug = base;
  // "all" est réservé à la recherche sans filtre
  for (let i = 2; slug === "all" || (await db.activity.findUnique({ where: { slug } })); i++) slug = `${base}-${i}`;
  return db.activity.create({ data: { ...withHealthRules(input), slug } });
}

/** L'adresse (slug) ne change jamais : les liens de recherche déjà partagés restent valables. */
export async function updateActivity(id: string, input: ActivityInput) {
  const current = await db.activity.findUnique({ where: { id }, include: { _count: { select: { venues: true } } } });
  if (!current) throw new ActivityError("Métier introuvable.", 404);
  // Des établissements déjà en ligne échapperaient à la vérification, ou garderaient des données de cabinet
  if (input.isHealth !== current.isHealth && current._count.venues > 0) {
    throw new ActivityError("Des établissements exercent ce métier : le réglage « Métier de santé » ne peut plus changer. Créez un autre métier.", 409);
  }
  await assertNameFree(input.name, id);
  return db.activity.update({ where: { id }, data: withHealthRules(input) });
}

export async function deleteActivity(id: string) {
  const activity = await db.activity.findUnique({ where: { id }, include: { _count: { select: { venues: true } } } });
  if (!activity) throw new ActivityError("Métier introuvable.", 404);
  if (activity._count.venues > 0) throw new ActivityError("Des établissements exercent ce métier. Désactivez-le plutôt.", 409);
  if ((await db.activity.count()) === 1) throw new ActivityError("Gardez au moins un métier.", 409);
  await db.activity.delete({ where: { id } });
}

/** Métier choisi à la création d'un établissement : il doit être proposé. */
export async function resolveSelectedActivity(id: string | null | undefined): Promise<Activity | null> {
  if (!id) return null;
  const activity = await db.activity.findUnique({ where: { id } });
  if (!activity?.isActive || (activity.isHealth && !(await getPlatformSettings()).healthEnabled)) throw new ActivityError("Ce métier n'est plus proposé. Choisissez-en un autre.");
  return activity;
}

/** TVA des prestations : choix du salon, sinon taux de son métier. */
export function serviceVatRate(venue: { serviceVatRateBps: number | null; activity: { vatRateBps: number } | null }): number {
  return venue.serviceVatRateBps ?? venue.activity?.vatRateBps ?? DEFAULT_SERVICE_VAT_BPS;
}
