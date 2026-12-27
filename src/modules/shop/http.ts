import { jsonError } from "@/lib/api-route";
import { MediaError } from "@/modules/media/media.service";
import { ShopError } from "./errors";

/** Les erreurs métier s'affichent telles quelles ; les autres sont journalisées et remplacées. */
export function shopErrorResponse(err: unknown, fallback: string) {
  if (err instanceof ShopError || err instanceof MediaError) return jsonError(err.message, err.status);
  console.error(fallback, err);
  return jsonError(fallback, 500);
}
