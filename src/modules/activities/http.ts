import { jsonError } from "@/lib/api-route";
import { ActivityError } from "./activity.service";

export function activityErrorResponse(err: unknown, fallback: string) {
  if (err instanceof ActivityError) return jsonError(err.message, err.status);
  console.error(fallback, err);
  return jsonError(fallback, 500);
}
