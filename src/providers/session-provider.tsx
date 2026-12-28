"use client";

import { useEffect } from "react";
import { SessionProvider as NextAuthSessionProvider, useSession } from "next-auth/react";

const isPrivate = (path: string) =>
  /^\/(admin|account)(\/|$)/.test(path) || (path.startsWith("/pro/") && path !== "/pro/join");

/** Session fermée côté serveur alors qu'une page privée est affichée : retour à la connexion. */
function ExpiredSessionRedirect() {
  const { status } = useSession();

  useEffect(() => {
    if (status === "unauthenticated" && isPrivate(window.location.pathname)) {
      window.location.replace(`/login?callbackUrl=${encodeURIComponent(window.location.href)}`);
    }
  }, [status]);

  return null;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextAuthSessionProvider>
      <ExpiredSessionRedirect />
      {children}
    </NextAuthSessionProvider>
  );
}
