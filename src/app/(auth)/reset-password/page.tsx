"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, KeyRound, LinkIcon } from "lucide-react";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { InlineSkeleton } from "@/components/ui/inline-skeleton";

interface TokenInfo {
  firstName: string;
  email: string;
  isInvitation: boolean;
}

interface ResetResult {
  email: string;
  role: "ADMIN" | "PRO" | "CUSTOMER";
}

const PASSWORD_RULES = [
  { label: "8 caractères minimum", test: (v: string) => v.length >= 8 },
  { label: "Une lettre majuscule", test: (v: string) => /[A-Z]/.test(v) },
  { label: "Un chiffre", test: (v: string) => /[0-9]/.test(v) },
];

const DESTINATION_BY_ROLE: Record<ResetResult["role"], string> = {
  ADMIN: "/admin/dashboard",
  PRO: "/pro/agenda",
  CUSTOMER: "/account",
};

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const tokenQuery = useQuery({
    queryKey: ["auth", "password-token", token],
    queryFn: async () => (await apiClient.get<TokenInfo>("/auth/reset-password", { params: { token } })).data,
    enabled: token.length > 0,
    retry: false,
    staleTime: Infinity,
  });

  const reset = useMutation({
    mutationFn: async () =>
      (await apiClient.post<ResetResult>("/auth/reset-password", { token, password })).data,
    onSuccess: async (result) => {
      // Connexion directe avec le nouveau mot de passe
      const login = await signIn("credentials", { email: result.email, password, redirect: false });
      if (!login?.error) {
        router.push(DESTINATION_BY_ROLE[result.role]);
        router.refresh();
      }
    },
  });

  const rulesOk = PASSWORD_RULES.every((r) => r.test(password));
  const matches = password.length > 0 && password === confirm;
  const info = tokenQuery.data;
  const resetError = reset.error as ApiErrorResponse | null;

  const header = (
    <div className="mb-8">
      <Link
        href="/login"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900 transition-colors mb-6 group"
      >
        <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
        <span>Retour à la connexion</span>
      </Link>
      <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center mb-4 text-primary-600">
        <KeyRound className="w-6 h-6 stroke-[1.75]" />
      </div>
      <h1 className="font-display text-3xl sm:text-4xl text-neutral-950 tracking-tight font-normal">
        {info?.isInvitation ? "Activez votre espace pro" : "Nouveau mot de passe"}
      </h1>
      <p className="text-sm sm:text-base text-neutral-600 mt-2 font-normal leading-relaxed">
        {tokenQuery.isPending && token ? (
          <InlineSkeleton width="w-64" height="h-5" />
        ) : info ? (
          <>
            Bonjour {info.firstName}, choisissez le mot de passe du compte{" "}
            <span className="font-semibold text-neutral-900">{info.email}</span>.
          </>
        ) : (
          "Choisissez un mot de passe sûr que vous n'utilisez nulle part ailleurs."
        )}
      </p>
    </div>
  );

  if (!token || tokenQuery.isError) {
    return (
      <div className="w-full">
        {header}
        <div className="p-6 rounded-2xl bg-white border border-neutral-200 space-y-4">
          <div className="flex items-start gap-3">
            <LinkIcon className="w-5 h-5 text-neutral-500 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-neutral-950">Ce lien n&apos;est plus valable</h2>
              <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                Il a expiré ou a déjà été utilisé. Demandez un nouveau lien, il arrivera en quelques secondes.
              </p>
            </div>
          </div>
          <Link href="/forgot-password" className="btn btn-primary w-full">
            <span>Recevoir un nouveau lien</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {header}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (rulesOk && matches) reset.mutate();
        }}
        className="space-y-4.5"
      >
        {resetError && <Alert variant="error" description={resetError.error} />}

        <div>
          <label htmlFor="new-password" className="block text-sm font-semibold text-neutral-800 mb-2">
            Nouveau mot de passe
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="input pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          <ul className="mt-3 grid gap-1.5">
            {PASSWORD_RULES.map((rule) => {
              const ok = rule.test(password);
              return (
                <li key={rule.label} className={`flex items-center gap-2 text-xs ${ok ? "text-emerald-700" : "text-neutral-500"}`}>
                  <Check className={`w-3.5 h-3.5 ${ok ? "opacity-100" : "opacity-30"}`} />
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <label htmlFor="confirm-password" className="block text-sm font-semibold text-neutral-800 mb-2">
            Confirmer le mot de passe
          </label>
          <input
            id="confirm-password"
            type={showPassword ? "text" : "password"}
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            aria-invalid={confirm.length > 0 && !matches}
            className="input"
          />
          {confirm.length > 0 && !matches && (
            <p className="text-xs text-red-700 mt-2">Les deux mots de passe ne correspondent pas.</p>
          )}
        </div>

        <button
          type="submit"
          disabled={!rulesOk || !matches || reset.isPending || reset.isSuccess || tokenQuery.isPending}
          className="btn btn-primary w-full h-13 rounded-2xl text-sm font-semibold normal-case mt-4 shadow-sm"
        >
          {reset.isPending || reset.isSuccess ? (
            <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <span>{info?.isInvitation ? "Activer mon espace" : "Enregistrer et me connecter"}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<InlineSkeleton width="w-full" height="h-64" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
