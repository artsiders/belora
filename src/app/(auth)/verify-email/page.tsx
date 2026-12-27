"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, LinkIcon, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";
import { AUTH_ME_QUERY_KEY } from "@/components/auth/email-verification-banner";

interface VerifyResult {
  email: string;
  role: "ADMIN" | "PRO" | "CUSTOMER";
}

const DESTINATION: Record<VerifyResult["role"], { href: string; label: string }> = {
  ADMIN: { href: "/admin/dashboard", label: "Aller à l'administration" },
  PRO: { href: "/pro/agenda", label: "Ouvrir mon agenda" },
  CUSTOMER: { href: "/search", label: "Réserver un soin" },
};

function VerifyEmailContent() {
  const token = useSearchParams().get("token") ?? "";
  const { status } = useSession();
  const queryClient = useQueryClient();
  const started = useRef(false);

  const verify = useMutation({
    mutationFn: async () => (await apiClient.post<VerifyResult>("/auth/verify-email", { token })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY, exact: true }),
  });

  const resend = useMutation({
    mutationFn: async () => (await apiClient.post("/auth/resend-verification")).data,
    onSuccess: () => toast.success("Un nouveau lien vient de vous être envoyé."),
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  // Le lien est à usage unique : on ne l'envoie qu'une fois, même en double rendu.
  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      verify.mutate();
    }
  }, [token, verify]);

  if (token && (verify.isIdle || verify.isPending)) {
    return (
      <div className="w-full space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center text-primary-600">
          <MailCheck className="w-6 h-6 stroke-[1.75]" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl text-neutral-950 tracking-tight font-normal">
          Confirmation en cours
        </h1>
        <InlineSkeleton width="w-72" height="h-5" />
      </div>
    );
  }

  if (verify.isSuccess) {
    const destination = DESTINATION[verify.data.role];
    return (
      <div className="w-full">
        <div className="p-8 rounded-2xl bg-primary-50/20 border border-primary-200 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-primary-50 text-primary-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 stroke-[2]" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl text-neutral-950 font-medium">Adresse e-mail confirmée</h1>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Merci ! <span className="font-semibold text-neutral-900">{verify.data.email}</span> est
              maintenant confirmée. Vous recevrez vos confirmations et rappels à cette adresse.
            </p>
          </div>
          <Link href={status === "authenticated" ? destination.href : "/login"} className="btn btn-dark inline-flex">
            <span>{status === "authenticated" ? destination.label : "Me connecter"}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="p-6 rounded-2xl bg-white border border-neutral-200 space-y-4">
        <div className="flex items-start gap-3">
          <LinkIcon className="w-5 h-5 text-neutral-500 mt-0.5 shrink-0" />
          <div>
            <h1 className="text-base font-semibold text-neutral-950">Ce lien n&apos;est plus valable</h1>
            <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
              Il a expiré ou a déjà été utilisé. Si votre adresse est déjà confirmée, vous n&apos;avez rien à faire.
            </p>
          </div>
        </div>
        {status === "authenticated" ? (
          <button
            type="button"
            onClick={() => resend.mutate()}
            disabled={resend.isPending || resend.isSuccess}
            className="btn btn-primary w-full"
          >
            {resend.isSuccess ? "Lien envoyé" : "Recevoir un nouveau lien"}
          </button>
        ) : (
          <Link href="/login" className="btn btn-primary w-full">
            <span>Me connecter pour recevoir un nouveau lien</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<InlineSkeleton width="w-full" height="h-48" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
