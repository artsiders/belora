"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import { Drawer } from "@/components/pro-dashboard/ui/drawer";
import { FormInput, FormRadio, FormTextarea } from "@/components/pro-dashboard/ui/form-controls";
import { Alert } from "@/components/ui/alert";
import { createOrderSchema } from "@/lib/validations/shop.schema";
import { discountedPrice } from "@/modules/shop/rules";
import { euros, formatDay, formatDayTime } from "@/modules/shop/format";
import type { PublicShop } from "@/modules/shop/shop.service";
import type { Cart } from "./use-cart";

interface CheckoutDrawerProps {
  shop: PublicShop;
  cart: Cart;
  source: "marketplace" | "direct";
  isOpen: boolean;
  onClose: () => void;
}

export function CheckoutDrawer({ shop, cart, source, isOpen, onClose }: CheckoutDrawerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, status } = useSession();
  const user = session?.user;
  const { settings, venue } = shop;

  // Tant que le client n'a rien saisi, le formulaire reprend les coordonnées de son compte
  const [draft, setDraft] = useState<{ clientName?: string; clientPhone?: string; clientEmail?: string }>({});
  const [now] = useState(() => Date.now());
  const [note, setNote] = useState("");
  const [choice, setChoice] = useState<string | null>(null); // "standalone" ou identifiant du rendez-vous
  const [showErrors, setShowErrors] = useState(false);
  const values = {
    clientName: draft.clientName ?? [user?.firstName, user?.lastName].filter(Boolean).join(" "),
    clientPhone: draft.clientPhone ?? user?.phone ?? "",
    clientEmail: draft.clientEmail ?? user?.email ?? "",
  };

  const { data: bookings = [], isLoading: isLoadingBookings } = useQuery({
    queryKey: ["account", "pickup-bookings", venue.id],
    queryFn: async () =>
      (await apiClient.get<{ bookings: { id: string; startTime: string; serviceName: string }[] }>("/account/pickup-bookings", { params: { shop: venue.id } })).data.bookings,
    enabled: isOpen && status === "authenticated" && settings.pickupWithBooking,
    staleTime: 60_000,
  });

  const selected = choice ?? bookings[0]?.id ?? (settings.pickupStandalone ? "standalone" : null);
  const bookingId = selected && selected !== "standalone" ? selected : null;
  const discount = bookingId ? settings.bookingDiscountPercent : 0;
  const totalCents = cart.lines.reduce((acc, l) => acc + discountedPrice(l.product.priceCents, discount) * l.quantity, 0);
  const readyFrom = formatDay(new Date(now + settings.prepHours * 3_600_000).toISOString());

  const payload = {
    venueId: venue.id,
    items: cart.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
    bookingId,
    ...values,
    note,
    source,
  };
  const parsed = createOrderSchema.safeParse(payload);
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;

  const submit = useMutation({
    mutationFn: async () => (await apiClient.post<{ order: { token: string } }>("/shop/orders", payload)).data.order,
    onSuccess: ({ token }) => {
      cart.clear();
      queryClient.invalidateQueries({ queryKey: ["account", "orders"] });
      router.push(`/order/${token}?new=1`);
    },
    // Un produit a pu partir entre-temps : on recharge les quantités
    onError: () => queryClient.invalidateQueries({ queryKey: ["shop", venue.slug] }),
  });

  const needsLogin = settings.requireAccount && status === "unauthenticated";
  const field = (key: keyof typeof values) => ({
    value: values[key],
    error: showErrors ? errors[key] : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft((prev) => ({ ...prev, [key]: e.target.value })),
  });

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Retrait et coordonnées"
      subtitle={venue.name}
      width="md"
      footer={
        needsLogin ? undefined : (
          <div className="w-full space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-neutral-600">À régler au salon</span>
              <span className="text-xl font-bold tabular-nums text-neutral-950">{euros(totalCents)}</span>
            </div>
            <button type="submit" form="shop-checkout" disabled={submit.isPending || submit.isSuccess || !selected || cart.lines.length === 0} className="btn btn-primary btn-block">
              {submit.isPending || submit.isSuccess ? "Envoi..." : settings.autoAccept ? "Réserver mes produits" : "Envoyer ma demande"}
            </button>
          </div>
        )
      }
    >
      {needsLogin ? (
        <div className="space-y-4">
          <p className="text-base text-neutral-700">Ce salon demande un compte pour commander. Votre panier vous attend ici.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/login?callbackUrl=${encodeURIComponent(`/venue/${venue.slug}/shop`)}`} className="btn btn-primary">
              Me connecter
            </Link>
            <Link href="/register" className="btn btn-outline">
              Créer un compte
            </Link>
          </div>
        </div>
      ) : (
        <form
          id="shop-checkout"
          noValidate
          className="space-y-8"
          onSubmit={(e) => {
            e.preventDefault();
            setShowErrors(true);
            if (parsed.success && !submit.isPending && !submit.isSuccess) submit.mutate();
          }}
        >
          {submit.isError && <Alert variant="error" description={(submit.error as unknown as ApiErrorResponse).error} />}

          <fieldset className="space-y-4">
            <legend className="text-base font-bold text-neutral-950 mb-3">Quand passez-vous ?</legend>
            {isLoadingBookings && <div className="h-12 rounded-lg bg-neutral-100 animate-pulse" />}
            {bookings.map((b) => (
              <FormRadio
                key={b.id}
                name="pickup"
                checked={selected === b.id}
                onChange={() => setChoice(b.id)}
                label={`À mon rendez-vous, ${formatDayTime(b.startTime)}`}
                description={settings.bookingDiscountPercent > 0 ? `${b.serviceName}. ${settings.bookingDiscountPercent} % de remise sur vos produits.` : b.serviceName}
              />
            ))}
            {settings.pickupStandalone && (
              <FormRadio
                name="pickup"
                checked={selected === "standalone"}
                onChange={() => setChoice("standalone")}
                label="En passant au salon"
                description={`Prêt à partir du ${readyFrom}, gardé ${settings.holdDays} jour${settings.holdDays > 1 ? "s" : ""}.`}
              />
            )}
            {!isLoadingBookings && !selected && (
              <p className="text-sm text-neutral-700">
                Ce salon remet les produits pendant un rendez-vous.{" "}
                <Link href={`/book/${venue.slug}`} className="text-primary-700 font-semibold underline underline-offset-2">
                  Prendre rendez-vous
                </Link>
                {status === "unauthenticated" && (
                  <>
                    {" "}
                    ou{" "}
                    <Link href={`/login?callbackUrl=${encodeURIComponent(`/venue/${venue.slug}/shop`)}`} className="text-primary-700 font-semibold underline underline-offset-2">
                      me connecter
                    </Link>{" "}
                    pour retrouver les miens
                  </>
                )}
                .
              </p>
            )}
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-base font-bold text-neutral-950 mb-3">Vos coordonnées</legend>
            <FormInput label="Nom et prénom" required autoComplete="name" {...field("clientName")} />
            <FormInput label="Téléphone" required type="tel" autoComplete="tel" {...field("clientPhone")} />
            <FormInput label="E-mail" type="email" autoComplete="email" helper="Pour recevoir la confirmation et savoir quand passer." {...field("clientEmail")} />
            {settings.allowNote && <FormTextarea label="Message au salon" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}
          </fieldset>
        </form>
      )}
    </Drawer>
  );
}
