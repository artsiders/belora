"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Mail, ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");

  const request = useMutation({
    mutationFn: async (value: string) => (await apiClient.post("/auth/forgot-password", { email: value })).data,
  });
  const isLoading = request.isPending;
  const submitted = request.isSuccess;
  const error = request.error as ApiErrorResponse | null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    request.mutate(email.trim());
  };

  return (
    <div className="w-full">
      <div className="mb-8">

        <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center mb-4 text-primary-600">
          <KeyRound className="w-6 h-6 stroke-[1.75]" />
        </div>

        <h1 className="font-display text-3xl sm:text-4xl text-neutral-950 tracking-tight font-normal">
          Mot de passe oublié
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 mt-2 font-normal leading-relaxed">
          Saisissez l’adresse e-mail associée à votre compte Prestalinea. Nous vous
          enverrons un lien sécurisé à usage unique pour en définir un nouveau.
        </p>
      </div>

      {submitted ? (
        <div className="p-8 rounded-2xl bg-primary-50/20 border border-primary-200 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-primary-50 text-primary-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 stroke-[2]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl text-neutral-950 font-medium">
              Vérifiez votre boîte de réception
            </h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Si un compte existe pour{" "}
              <span className="font-semibold text-neutral-900">{email}</span>, vous allez
              recevoir un lien pour choisir un nouveau mot de passe. Il est valable 1 heure.
              Pensez à vérifier vos courriers indésirables.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/login"
              className="btn btn-dark inline-flex"
            >
              <span>Retour à la connexion</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4.5">
          {error && <Alert variant="error" description={error.error} />}
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-sm font-semibold text-neutral-800 mb-2"
            >
              Adresse e-mail du compte
            </label>
            <div className="relative">
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nom@exemple.com"
                autoComplete="email"
                className="input pr-12"
              />
              <Mail className="w-5 h-5 text-neutral-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn btn-primary w-full h-13 rounded-2xl text-sm font-semibold normal-case mt-4 shadow-sm"
          >
            {isLoading ? (
              <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Recevoir le lien</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-sm text-neutral-500 text-center pt-3">
            Vous vous souvenez de votre mot de passe ?{" "}
            <Link
              href="/login"
              className="text-neutral-900 font-semibold underline underline-offset-2 hover:text-primary-600 transition-colors"
            >
              Se connecter
            </Link>
          </p>

          <p className="text-sm text-neutral-500 text-center">
            Vous n’avez plus accès à cet e-mail ?{" "}
            <Link
              href="/help"
              className="text-neutral-900 font-semibold underline underline-offset-2 hover:text-primary-600 transition-colors"
            >
              Contacter l’assistance Prestalinea
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
