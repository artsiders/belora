"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { toast } from "sonner";
import { ActivitySelect } from "@/components/activities/activity-select";
import { FormInput } from "@/components/pro-dashboard/ui/form-controls";
import { Modal } from "@/components/pro-dashboard/ui/modal";
import { useEstablishment } from "@/contexts/pro-establishment-context";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { completeVenueSchema, type CompleteVenueInput } from "@/lib/validations/onboarding.schema";

const EMPTY: CompleteVenueInput = { activityId: "", firstName: "", lastName: "", phone: "", address: "", postalCode: "", city: "" };
const FORM_ID = "complete-profile-form";

/** Après l'inscription courte : ce qui manque pour que le salon soit visible en ligne. */
export function CompleteProfileBanner() {
  const queryClient = useQueryClient();
  const { update: refreshSession } = useSession();
  const { currentEstablishment } = useEstablishment();
  const isWelcome = useSearchParams().get("welcome") === "1";
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [showErrors, setShowErrors] = useState(false);

  const parsed = completeVenueSchema.safeParse(form);
  const error = (key: keyof CompleteVenueInput) => (showErrors && !parsed.success ? parsed.error.issues.find((i) => i.path[0] === key)?.message : undefined);
  const field = (key: keyof CompleteVenueInput) => ({
    value: form[key],
    error: error(key),
    required: true,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const save = useMutation({
    mutationFn: async (input: CompleteVenueInput) => (await apiClient.post<{ status: string }>("/pro/onboarding", input)).data,
    onSuccess: ({ status }) => {
      toast.success(status === "PUBLISHED" ? "Votre salon est en ligne. Ajoutez vos prestations pour recevoir des réservations." : "Fiche complète. Notre équipe la vérifie avant sa mise en ligne.");
      setOpenChoice(false);
      queryClient.invalidateQueries({ queryKey: ["pro"] });
      void refreshSession();
    },
    onError: (err: ApiErrorResponse) => toast.error(err.error),
  });

  if (!currentEstablishment?.access?.isManager || currentEstablishment.status !== "DRAFT" || currentEstablishment.address) return null;
  const isOpen = openChoice ?? isWelcome;

  return (
    <>
      <div className="shrink-0 border-b border-primary-200 bg-primary-50 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 text-sm text-neutral-900">
        <p className="flex items-center gap-2 min-w-0">
          <Store className="w-4 h-4 shrink-0 text-primary-700" aria-hidden />
          Votre salon n&apos;est pas encore visible en ligne.
        </p>
        <button type="button" onClick={() => setOpenChoice(true)} className="btn btn-primary btn-sm shrink-0">
          Compléter
        </button>
      </div>
      <Modal
        isOpen={isOpen}
        onClose={() => setOpenChoice(false)}
        title="Mettre votre salon en ligne"
        description="Ces informations figurent sur votre fiche publique. Vous pourrez les modifier."
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <button type="button" onClick={() => setOpenChoice(false)} className="btn btn-outline btn-sm">
              Plus tard
            </button>
            <button type="submit" form={FORM_ID} disabled={save.isPending} className="btn btn-primary btn-sm">
              {save.isPending ? "Un instant..." : "Terminer"}
            </button>
          </div>
        }
      >
        <form
          id={FORM_ID}
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setShowErrors(true);
            if (parsed.success) save.mutate(parsed.data);
          }}
        >
          <div>
            <ActivitySelect required value={form.activityId || null} onChange={(id) => setForm((f) => ({ ...f, activityId: id ?? "" }))} />
            {error("activityId") && <p className="mt-1.5 text-sm text-rose-600">{error("activityId")}</p>}
          </div>
          <FormInput label="Adresse du salon" autoComplete="street-address" {...field("address")} />
          <div className="grid grid-cols-2 gap-3">
            <FormInput label="Code postal" inputMode="numeric" maxLength={5} autoComplete="postal-code" {...field("postalCode")} />
            <FormInput label="Ville" autoComplete="address-level2" {...field("city")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormInput label="Votre prénom" autoComplete="given-name" {...field("firstName")} />
            <FormInput label="Votre nom" autoComplete="family-name" {...field("lastName")} />
          </div>
          <FormInput label="Téléphone du salon" type="tel" autoComplete="tel" {...field("phone")} />
          <p className="text-sm text-neutral-600">
            Vos horaires, photos et prestations se règlent ensuite dans{" "}
            <Link href="/pro/settings/establishment" onClick={() => setOpenChoice(false)} className="underline underline-offset-2">
              les réglages
            </Link>
            .
          </p>
        </form>
      </Modal>
    </>
  );
}
