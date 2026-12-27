import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo } from "sharp";
import { db } from "@/lib/db";
import { MAX_IMAGE_BYTES } from "./limits";

const MAX_DIMENSION = 1600;
const ORPHAN_AGE_MS = 24 * 3_600_000;

export class MediaError extends Error {
  status = 400;
}

function uploadDir() {
  return process.env.UPLOAD_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".uploads");
}

function filePath(id: string) {
  // L'identifiant compose un chemin disque : lettres et chiffres uniquement
  if (!/^[a-z0-9]{10,40}$/.test(id)) throw new MediaError("Image introuvable.");
  return path.join(uploadDir(), `${id}.webp`);
}

/** Refuse une photo inconnue ou envoyée par un autre salon. */
export async function assertOwnImages(venueId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length && (await db.mediaAsset.count({ where: { id: { in: unique }, venueId } })) !== unique.length) {
    throw new MediaError("Une photo est introuvable : ajoutez-la de nouveau.");
  }
}

/** Ré-encode l'image : le fichier d'origine et ses métadonnées (position GPS…) ne sont jamais conservés. */
export async function saveImage(venueId: string, file: File) {
  if (file.size > MAX_IMAGE_BYTES) throw new MediaError("Image trop lourde : 5 Mo maximum.");
  let output: { data: Buffer; info: OutputInfo };
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error("format");
    output = await image
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new MediaError("Fichier illisible : envoyez une image JPG, PNG ou WebP.");
  }

  const asset = await db.mediaAsset.create({
    data: { venueId, width: output.info.width, height: output.info.height, bytes: output.info.size },
  });
  try {
    await mkdir(uploadDir(), { recursive: true });
    await writeFile(filePath(asset.id), output.data);
  } catch (err) {
    await db.mediaAsset.delete({ where: { id: asset.id } });
    throw err;
  }
  return { id: asset.id, width: asset.width, height: asset.height };
}

export async function readImage(id: string): Promise<Buffer | null> {
  try {
    return await readFile(filePath(id));
  } catch {
    return null;
  }
}

/** Supprime les images qui ne servent plus : remplacées, ou envoyées sans que la fiche soit enregistrée. */
export async function pruneUnusedImages(now = new Date()): Promise<number> {
  const unused = await db.$queryRaw<{ id: string }[]>`
    SELECT m.id FROM media_assets m
    WHERE m."createdAt" < ${new Date(now.getTime() - ORPHAN_AGE_MS)}
      AND NOT EXISTS (SELECT 1 FROM products p WHERE m.id = ANY(p.images))
      AND NOT EXISTS (SELECT 1 FROM venues v WHERE m.id = ANY(v.images))
      AND NOT EXISTS (SELECT 1 FROM product_order_lines l WHERE l.image = m.id)
    LIMIT 200`;
  for (const { id } of unused) {
    await unlink(filePath(id)).catch(() => {});
    await db.mediaAsset.delete({ where: { id } });
  }
  return unused.length;
}
