import type { Prisma } from "@prisma/client";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { getPlatformSettings } from "@/modules/billing/platform-settings.service";
import { readLegalSettings, type LegalSettings } from "./legal";

export const LEGAL_TAG = "legal";

export interface LegalData {
  settings: LegalSettings;
  /** Dernier enregistrement dans l'administration, au format ISO. */
  updatedAt: string | null;
}

export async function getLegalData(): Promise<LegalData> {
  const { legalSettings, legalUpdatedAt } = await getPlatformSettings();
  return { settings: readLegalSettings(legalSettings), updatedAt: legalUpdatedAt?.toISOString() ?? null };
}

export async function updateLegalSettings(settings: LegalSettings): Promise<LegalData> {
  const { id } = await getPlatformSettings();
  await db.platformSetting.update({ where: { id }, data: { legalSettings: settings as unknown as Prisma.InputJsonObject, legalUpdatedAt: new Date() } });
  return getLegalData();
}

export async function getCachedLegalData(): Promise<LegalData> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag(LEGAL_TAG);
  return getLegalData();
}
