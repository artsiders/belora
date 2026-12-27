"use client";

import { useQuery } from "@tanstack/react-query";
import { ADMIN_LEGAL_KEY, LegalSettingsForm } from "@/components/admin/legal/legal-settings-form";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { LoadError } from "@/components/ui/load-error";
import { apiClient } from "@/lib/api-client";
import type { LegalData } from "@/modules/legal/legal.service";

export default function AdminLegalPage() {
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ADMIN_LEGAL_KEY,
    queryFn: async () => (await apiClient.get<LegalData>("/admin/legal")).data,
    staleTime: 60_000,
  });
  return (
    <div className="space-y-8 container mx-auto">
      <AdminPageHeader title="Pages légales" description="Mentions légales, conditions et confidentialité." />
      {isError ? (
        <LoadError message="Impossible de charger les pages légales." onRetry={() => refetch()} isRetrying={isFetching} />
      ) : data ? (
        <LegalSettingsForm key={JSON.stringify(data.settings)} settings={data.settings} />
      ) : (
        <p className="text-sm text-neutral-500" aria-busy="true">
          Chargement des pages légales...
        </p>
      )}
    </div>
  );
}
