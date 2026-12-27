"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";

/** Envoie le lien de changement de mot de passe à l'adresse du compte. */
export function ChangePasswordButton({ email }: { email: string | undefined }) {
  const request = useMutation({
    mutationFn: async () => (await apiClient.post("/auth/forgot-password", { email })).data,
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  if (request.isSuccess) return <p className="text-neutral-600 leading-relaxed" role="status">Un lien valable 1 heure vient d’être envoyé à {email}.</p>;
  return (
    <button type="button" onClick={() => request.mutate()} disabled={!email || request.isPending} className="btn btn-outline btn-sm">
      {request.isPending ? "Envoi..." : "Changer mon mot de passe"}
    </button>
  );
}
