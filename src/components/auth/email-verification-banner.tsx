"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";

interface MeResponse {
  user: { email: string; emailVerified: boolean };
}

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

/**
 * Bandeau affiché tant que l'adresse e-mail du compte n'est pas confirmée,
 * avec renvoi du lien de confirmation.
 */
export function EmailVerificationBanner({ className = "" }: { className?: string }) {
  const [sentTo, setSentTo] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => (await apiClient.get<MeResponse>("/auth/me")).data,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
  });

  const resend = useMutation({
    mutationFn: async () => (await apiClient.post("/auth/resend-verification")).data,
    onSuccess: () => {
      setSentTo(data?.user.email ?? null);
      toast.success("Lien de confirmation envoyé.");
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  if (!data || data.user.emailVerified) return null;

  return (
    <Alert
      variant="info"
      icon={MailCheck}
      className={className}
      title="Confirmez votre adresse e-mail"
      description={
        sentTo
          ? `Un nouveau lien vient d'être envoyé à ${sentTo}. Pensez à vérifier vos courriers indésirables.`
          : `Cliquez sur le lien reçu à ${data.user.email} pour recevoir vos confirmations et sécuriser votre compte.`
      }
      action={
        sentTo
          ? undefined
          : { label: "Renvoyer le lien", onClick: () => resend.mutate(), isLoading: resend.isPending }
      }
    />
  );
}
