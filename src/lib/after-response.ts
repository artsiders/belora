import { after } from "next/server";

/**
 * Lance une tâche après l'envoi de la réponse (e-mails…).
 * Hors contexte de requête Next (tests, scripts), la tâche part simplement en arrière-plan.
 */
export function runAfterResponse(task: () => Promise<unknown>): void {
  try {
    after(task);
  } catch {
    void task().catch((err) => console.error("[after-response]", err));
  }
}
