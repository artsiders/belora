"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ADMIN_HOME_KEY, HomeSettingsForm, type AdminHomeData } from "@/components/admin/home/home-settings-form";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { LoadError } from "@/components/ui/load-error";

export default function AdminHomePage() {
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ADMIN_HOME_KEY,
    queryFn: async () => (await apiClient.get<AdminHomeData>("/admin/home")).data,
    staleTime: 60_000,
  });
  return (
    <div className="space-y-8 container mx-auto">
      <AdminPageHeader title="Accueil et menu" description="Les textes, les sections et leur ordre. Les salons et les produits viennent toujours des vraies fiches." />
      <Link href="/" target="_blank" className="btn btn-outline btn-sm">
        <ExternalLink className="w-4 h-4" />
        Voir l&apos;accueil
      </Link>
      {isError ? (
        <LoadError message="Impossible de charger les réglages de l'accueil." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : data ? (
        <HomeSettingsForm key={JSON.stringify(data.settings)} settings={data.settings} demoVenues={data.demoVenues} />
      ) : (
        <p className="text-sm text-neutral-500" aria-busy="true">
          Chargement des réglages...
        </p>
      )}
    </div>
  );
}
