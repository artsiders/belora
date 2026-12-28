"use client";

import { capitalize, venueWords, type VisitType } from "@/modules/health/health";
import { useState, useMemo, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  BookingProductsPicker,
  bookingMissingCents,
  bookingProductLines,
  useBookingShop,
  type BookingProducts,
} from "@/components/shop/booking-products";
import { Rating } from "@/components/venues/venue-tile";
import { cancellationTerms, PaymentBreakdown } from "@/components/payment/payment-breakdown";
import { computeOnlinePaymentCents } from "@/modules/booking/booking-policy";
import { formatCentsToEuros } from "@/lib/utils/money";
import type { BookableService, BookingVenue } from "@/modules/venues/booking-page.service";
import { euros } from "@/modules/shop/format";
import {
  Check,
  ChevronRight,
  User,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Gift,
} from "lucide-react";

/** Deux réponses possibles, côte à côte. */
function ChoicePair<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-neutral-900 mb-1">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`h-11 px-3 rounded-lg border flex items-center justify-center text-center text-sm font-semibold cursor-pointer transition-colors has-focus-visible:ring-2 has-focus-visible:ring-primary-600 ${
              value === o.value ? "bg-neutral-900 border-neutral-900 text-white" : "bg-white border-neutral-200 text-neutral-800 hover:border-neutral-400"
            }`}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface BookClientProps {
  venue: BookingVenue;
}

const DAYS_SHOWN = 14;
const price = (cents: number) => formatCentsToEuros(cents, false);

/** Jours proposés, comptés dans le fuseau du salon et jamais au-delà de ce qu'il autorise. */
function generateUpcomingDays(maxAdvanceDays: number, timeZone: string) {
  const now = Date.now();
  return Array.from({ length: Math.max(1, Math.min(DAYS_SHOWN, maxAdvanceDays + 1)) }, (_, i) => {
    const dayCode = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(now + i * 24 * 3_600_000));
    const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(dayCode));
    return {
      label: i === 0 ? "Aujourd'hui" : i === 1 ? "Demain" : format({ weekday: "short" }),
      dayLabel: format({ day: "numeric", month: "short" }),
      dateLabel: format({ weekday: "long", day: "numeric", month: "long" }),
      dayCode,
    };
  });
}

export function BookClient({ venue }: BookClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialServiceId = searchParams.get("service");
  const isHealth = venue.isHealth;
  const words = venueWords(isHealth);
  const isGift = !isHealth && searchParams.get("gift") === "true";
  // Lien direct partagé par le salon : réservation sans commission d'acquisition
  const bookingSource = searchParams.get("source") === "direct" ? "direct" : "marketplace";

  const allowStaffChoice = venue.allowStaffChoice && venue.staff.length > 0;
  const upcomingDays = useMemo(
    () => generateUpcomingDays(venue.maxAdvanceDays, venue.timezone),
    [venue.maxAdvanceDays, venue.timezone]
  );

  // 1. Sélection des prestations
  const [selectedServices, setSelectedServices] = useState<BookableService[]>(() => {
    if (initialServiceId) {
      const s = venue.services.find((item) => item.id === initialServiceId);
      if (s) return [s];
    }
    return venue.services.length > 0 ? [venue.services[0]] : [];
  });

  // Étape actuelle : 1: Prestations, 2: Artisan, 3: Date & Heure, 4: Coordonnées & Validation
  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialServiceId ? (allowStaffChoice ? 2 : 3) : 1);

  // Au changement d'étape, l'étape ouverte remonte en haut de l'écran
  const stepRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    stepRefs.current[step]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  // 2. Choix de l'artisan
  const [selectedArtisan, setSelectedArtisan] = useState<string>("any");

  // 3. Date et créneau sélectionnés
  const [selectedDayCode, setSelectedDayCode] = useState<string>(
    (upcomingDays.find((d) => d.dayCode === venue.nextDate) ?? upcomingDays[0]).dayCode,
  );
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>("");

  // 4. Coordonnées client & personnalisation du cadeau
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  // Cabinet de santé : aucun motif n'est demandé
  const [visitType, setVisitType] = useState<VisitType | null>(null);
  const [isForRelative, setIsForRelative] = useState(false);
  const [patientName, setPatientName] = useState("");

  // Produits de la boutique à emporter le jour du rendez-vous
  const bookingShop = useBookingShop(venue.slug, !isGift);
  const [chosenProducts, setChosenProducts] = useState<BookingProducts>({});
  const productLines = bookingProductLines(bookingShop, chosenProducts);
  const productsCents = productLines.reduce((acc, l) => acc + l.unitPriceCents * l.quantity, 0);

  // États de soumission et confirmation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    reference: string;
    startTime: string;
    staffName?: string;
    order: { token: string; reference: string } | null;
    orderError: string | null;
  } | null>(null);

  // Requête API vers le moteur de disponibilité en temps réel (Sprint 3 /api/availability)
  const serviceIdsParam = selectedServices.map((s) => s.id).join(",");
  const {
    data: availabilityData,
    isLoading: isLoadingSlots,
    isError: isSlotsError,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: [
      "availability",
      venue.id,
      selectedDayCode,
      serviceIdsParam,
      selectedArtisan,
    ],
    queryFn: async () => {
      if (!selectedDayCode || !serviceIdsParam) return { slots: [] };
      const params: Record<string, string> = {
        venueId: venue.id,
        date: selectedDayCode,
        serviceIds: serviceIdsParam,
      };
      if (selectedArtisan !== "any") {
        params.staffId = selectedArtisan;
      }
      const res = await apiClient.get<{
        slots: Array<
          string | { time: string; startTime?: string; endTime?: string }
        >;
        date: string;
      }>("/availability", {
        params,
      });
      return res.data;
    },
    enabled: step === 3 && Boolean(selectedDayCode && serviceIdsParam),
    staleTime: 30_000,
  });

  const rawSlots = availabilityData?.slots || [];
  const availableSlots = useMemo(() => {
    return rawSlots.map((slot, index) => {
      if (typeof slot === "string") {
        return { time: slot, startTime: undefined as string | undefined, key: `${slot}-${index}` };
      }
      return {
        time: slot.time,
        startTime: slot.startTime as string | undefined,
        key: slot.startTime || `${slot.time}-${index}`,
      };
    });
  }, [rawSlots]);

  // Réinitialiser le créneau sélectionné si l'on change de jour ou d'artisan
  useEffect(() => {
    setSelectedTimeSlot("");
  }, [selectedDayCode, selectedArtisan]);

  // Une même personne réalise tout le rendez-vous : on ne propose que celles habilitées partout
  const ableStaff = venue.staff.filter((m) =>
    selectedServices.every((s) => s.staffIds.length === 0 || s.staffIds.includes(m.id)),
  );
  const needsTwoBookings = selectedServices.length > 1 && ableStaff.length === 0;

  // Calculs financiers
  const totalDuration = selectedServices.reduce(
    (acc, s) => acc + s.durationMinutes,
    0,
  );
  const totalCents = selectedServices.reduce((acc, s) => acc + s.priceCents, 0);
  // Même calcul que le serveur, qui reste seul juge du montant
  const onlineCents = computeOnlinePaymentCents(selectedServices, venue.payment);

  const toggleService = (service: BookableService) => {
    setSelectedTimeSlot(""); // la durée change : le créneau est à rechoisir
    setSelectedArtisan("any"); // la personne choisie ne fait peut-être pas cette prestation
    // Une consultation par rendez-vous
    if (isHealth) {
      setSelectedServices([service]);
      return;
    }
    const exists = selectedServices.some((s) => s.id === service.id);
    if (exists) {
      if (selectedServices.length > 1) {
        setSelectedServices(
          selectedServices.filter((s) => s.id !== service.id),
        );
      }
    } else {
      setSelectedServices([...selectedServices, service]);
    }
  };

  const selectedDayInfo =
    upcomingDays.find((d) => d.dayCode === selectedDayCode) || upcomingDays[0];

  // Soumission finale de la réservation vers /api/bookings
  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTimeSlot) {
      setSubmitError("Veuillez sélectionner un horaire de rendez-vous.");
      setStep(3);
      return;
    }

    if (isHealth && !visitType) {
      setSubmitError("Indiquez s'il s'agit d'une première visite ou d'un suivi.");
      stepRefs.current[4]?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (bookingMissingCents(bookingShop, chosenProducts) > 0) return;

    let isLeaving = false; // vers la page de paiement : le bouton reste inactif jusqu'au bout
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // Heure exacte du créneau calculée par le moteur (dans le fuseau du salon)
      const slotStart = availableSlots.find((s) => s.time === selectedTimeSlot)?.startTime;
      if (!slotStart) {
        setSubmitError("Ce créneau n'est plus libre. Choisissez un autre horaire.");
        setStep(3);
        return;
      }

      const computedNotes = [
        isGift ? "[RENDEZ-VOUS OFFERT]" : null,
        isGift && recipientName.trim()
          ? `Bénéficiaire : ${recipientName.trim()}`
          : null,
        isGift && giftMessage.trim()
          ? `Message : "${giftMessage.trim()}"`
          : null,
        customerNotes.trim() || null,
      ]
        .filter(Boolean)
        .join("\n");

      const payload = {
        venueId: venue.id,
        serviceIds: selectedServices.map((s) => s.id),
        staffId: selectedArtisan !== "any" ? selectedArtisan : null,
        startTime: slotStart,
        clientName:
          isGift && recipientName.trim()
            ? `${customerName.trim()} (pour ${recipientName.trim()})`
            : customerName.trim(),
        clientEmail: customerEmail.trim() || undefined,
        clientPhone: customerPhone.trim(),
        notes: computedNotes || undefined,
        visitType: visitType ?? undefined,
        patientName: isHealth && isForRelative ? patientName.trim() : undefined,
        source: bookingSource,
        products: productLines.length
          ? productLines.map((l) => ({ productId: l.product.id, quantity: l.quantity }))
          : undefined,
      };

      const res = await apiClient.post<{
        booking: {
          id: string;
          reference: string;
          startTime: string;
          staff?: { name: string };
        };
        order: { token: string; reference: string } | null;
        orderError: string | null;
        paymentUrl: string | null;
      }>("/bookings", payload);

      if (res.data.paymentUrl) {
        isLeaving = true;
        router.push(`${res.data.paymentUrl}${res.data.orderError ? "?products=missing" : ""}`);
        return;
      }

      window.scrollTo({ top: 0 }); // la confirmation remplace le formulaire, en haut de page
      setConfirmedBooking({
        reference: res.data.booking.reference,
        startTime: res.data.booking.startTime,
        staffName: res.data.booking.staff?.name,
        order: res.data.order,
        orderError: res.data.orderError,
      });
    } catch (err: any) {
      const message =
        err?.error ||
        "Impossible de finaliser la réservation. Veuillez vérifier vos informations et réessayer.";
      setSubmitError(message);
      void refetchSlots(); // le créneau a pu partir entre-temps
      stepRefs.current[4]?.scrollIntoView({ behavior: "smooth", block: "start" });
    } finally {
      if (!isLeaving) setIsSubmitting(false);
    }
  };

  // Écran de confirmation de rendez-vous
  if (confirmedBooking) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto mb-6 shadow-2xs">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold text-neutral-950 mb-3">
          {isGift ? "Votre rendez-vous offert est réservé" : "Votre rendez-vous est réservé"}
        </h1>

        <div className="inline-block px-3 py-1.5 rounded-lg bg-neutral-100 border border-neutral-200 text-sm font-bold text-neutral-900 mb-6 num">
          Référence : {confirmedBooking.reference}
        </div>

        <p className="text-sm sm:text-base text-neutral-600 mb-8 leading-relaxed max-w-md mx-auto">
          {venue.name} {isGift && recipientName.trim() ? <>attend <strong className="text-neutral-950">{recipientName.trim()}</strong></> : isForRelative && patientName.trim() ? <>attend <strong className="text-neutral-950">{patientName.trim()}</strong></> : "vous attend"} le{" "}
          <strong className="text-neutral-950">{selectedDayInfo.dateLabel}</strong> à <strong className="text-neutral-950">{selectedTimeSlot}</strong>.
          {customerEmail.trim() && " Vous recevrez un e-mail de confirmation."}
        </p>

        {/* Récapitulatif du rendez-vous */}
        <div className="p-6 rounded-2xl bg-white border border-neutral-200/90 text-left mb-8 space-y-4 shadow-2xs">
          <div className="border-b border-neutral-200/80 pb-3">
            <h3 className="text-lg font-bold text-neutral-950">{venue.name}</h3>
            <p className="text-sm text-neutral-500">
              {venue.address}
            </p>
            {confirmedBooking.staffName && (
              <p className="text-sm text-primary-700 font-semibold mt-1">
                Avec {confirmedBooking.staffName}
              </p>
            )}
          </div>

          <div className="space-y-2 text-sm">
            <div className="text-neutral-500 font-medium">
              {isHealth ? "Consultation" : "Prestations réservées"} :
            </div>
            {selectedServices.map((s) => (
              <div
                key={s.id}
                className="flex justify-between gap-3 font-medium text-neutral-900"
              >
                <span>
                  {s.name} ({s.durationMinutes} min)
                </span>
                <span className="num font-bold shrink-0">{price(s.priceCents)}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-neutral-200/80 space-y-1.5 text-sm">
            <div className="flex justify-between font-bold text-neutral-950 text-base pt-1">
              <span>Total à régler {words.atVenue}</span>
              <span className="num text-primary-600">{price(totalCents)}</span>
            </div>
          </div>
        </div>

        {confirmedBooking.order && (
          <p className="mb-8 text-sm text-neutral-700">
            Vos produits vous attendront le jour du rendez-vous : {euros(productsCents)} à régler au salon, en plus de vos prestations.{" "}
            <Link href={`/order/${confirmedBooking.order.token}`} className="text-primary-700 font-semibold underline underline-offset-2">
              Voir ma commande
            </Link>
          </p>
        )}
        {confirmedBooking.orderError && (
          <p role="alert" className="mb-8 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
            Votre rendez-vous est confirmé, mais pas vos produits : {confirmedBooking.orderError}{" "}
            <Link href={`/venue/${venue.slug}/shop`} className="font-semibold underline underline-offset-2">
              Ouvrir la boutique
            </Link>
          </p>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href="/account" className="btn btn-primary w-full sm:w-auto">
            Voir mes rendez-vous
          </Link>
          <Link href="/" className="btn btn-outline w-full sm:w-auto">
            Retour à l’accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28 lg:pb-10">
      {/* En-tête du tunnel */}
      <div className="mb-8 py-6 border-b border-neutral-200/80 bg-primary-500">
        <div className="container-belora flex items-end justify-between gap-4">
          <div className="min-w-0">
            {/* 1. Fil d'Ariane */}
            <div className="flex items-center gap-2 mb-4 text-neutral-200">
              <Link href="/" className="hover:text-white transition-colors">
                Accueil
              </Link>
              <span>/</span>
              <Link
                href={`/search`}
                className="hover:text-white transition-colors"
              >
                {capitalize(words.venues)}
              </Link>
              <span>/</span>
              <span className="text-white font-medium truncate">{venue.name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-white">
                {isGift
                  ? `Offrir un rendez-vous chez ${venue.name}`
                  : isHealth ? `Rendez-vous : ${venue.name}` : `Réservation chez ${venue.name}`}
              </h1>
              {isGift && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-100 text-secondary-800 text-xs font-bold uppercase tracking-wider">
                  <Gift className="w-3.5 h-3.5 text-secondary-700" />
                  <span>À offrir</span>
                </span>
              )}
            </div>
            {isGift && (
              <p className="text-sm text-white mt-1 max-w-2xl leading-relaxed">
                Choisissez la prestation, le jour et l’heure pour la personne de votre choix. {onlineCents > 0 ? "Une partie ou la totalité se paie en ligne à la réservation." : "Vous ne payez rien en ligne : le règlement se fait au salon."}
              </p>
            )}
          </div>

          {/* Indicateur d'étape */}
          <div className="text-sm text-white hidden sm:block shrink-0 num">
            Étape <strong className="text-white">{step}</strong> sur 4
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start container-belora">
        {/* Colonne Gauche : Formulaire par étapes */}
        <div className="lg:col-span-8 space-y-6">
          {/* Étape 1 : Choix des prestations */}
          <div
            ref={(el) => {
              stepRefs.current[1] = el;
            }}
            className={`scroll-mt-4 p-6 rounded-2xl bg-white border transition-all ${
              step === 1
                ? "border-primary-600 shadow-sm"
                : "border-neutral-200/90"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-sm flex items-center justify-center font-bold">
                  1
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-950">
                  {isHealth ? "Choisissez votre consultation" : "Choisissez vos prestations"}
                </h2>
              </div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm text-primary-600 hover:underline font-semibold cursor-pointer"
                >
                  Modifier
                </button>
              )}
            </div>

            {step === 1 ? (
              <div className="space-y-3">
                {venue.services.map((service) => {
                  const isChecked = selectedServices.some(
                    (s) => s.id === service.id,
                  );
                  return (
                    <div
                      key={service.id}
                      onClick={() => toggleService(service)}
                      className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-4 ${
                        isChecked
                          ? "bg-neutral-50 border-primary-600 ring-1 ring-primary-600/20"
                          : "bg-white border-neutral-200/80 hover:border-neutral-300"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-5 h-5 ${isHealth ? "rounded-full" : "rounded-md"} border mt-0.5 flex items-center justify-center shrink-0 transition-colors ${
                            isChecked
                              ? "bg-neutral-950 border-neutral-950 text-white"
                              : "border-neutral-300 bg-white"
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-semibold text-neutral-950">
                            {service.name}
                          </h3>
                          <p className="text-sm text-neutral-500 flex items-center gap-2 mt-0.5 num">
                            <span>{service.durationMinutes} min</span>
                          </p>
                        </div>
                      </div>

                      <span className="text-sm sm:text-base font-bold text-neutral-950 num shrink-0">
                        {price(service.priceCents)}
                      </span>
                    </div>
                  );
                })}

                {needsTwoBookings && (
                  <p role="alert" className="text-sm text-rose-700">
                    Ces {words.services} ne sont pas faites par la même personne. Réservez-les en deux rendez-vous.
                  </p>
                )}
                <div className="pt-4 hidden lg:flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(allowStaffChoice ? 2 : 3)}
                    disabled={selectedServices.length === 0 || needsTwoBookings}
                    className="btn btn-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{allowStaffChoice ? "Choisir la personne" : "Choisir la date et l'heure"}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-sm text-neutral-700 space-y-1">
                {selectedServices.map((s) => (
                  <div key={s.id} className="flex justify-between">
                    <span>
                      {s.name} ({s.durationMinutes} min)
                    </span>
                    <span className="font-bold text-neutral-900 num shrink-0">
                      {price(s.priceCents)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Étape 2 : Choix du praticien (masquée si le salon attribue lui-même l'artisan) */}
          <div
            hidden={!allowStaffChoice}
            ref={(el) => {
              stepRefs.current[2] = el;
            }}
            className={`scroll-mt-4 p-6 rounded-2xl bg-white border transition-all ${
              step === 2
                ? "border-primary-600 shadow-sm"
                : "border-neutral-200/90"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-sm flex items-center justify-center font-bold">
                  2
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-950">
                  Avec qui ?
                </h2>
              </div>
              {step > 2 && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-sm text-primary-600 hover:underline font-semibold cursor-pointer"
                >
                  Modifier
                </button>
              )}
            </div>

            {step === 2 && (
              <div className="space-y-3">
                {/* Option Sans Préférence */}
                <div
                  onClick={() => setSelectedArtisan("any")}
                  className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center gap-4 ${
                    selectedArtisan === "any"
                      ? "bg-neutral-50 border-primary-600 ring-1 ring-primary-600/20"
                      : "bg-white border-neutral-200/80 hover:border-neutral-300"
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-neutral-950">
                      Sans préférence
                    </h3>
                    <p className="text-sm text-neutral-500">
                      La première personne disponible
                    </p>
                  </div>
                </div>

                {/* Liste des membres de l'équipe */}
                {ableStaff.map((member) => (
                  <div
                    key={member.id}
                    onClick={() => setSelectedArtisan(member.id)}
                    className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center gap-4 ${
                      selectedArtisan === member.id
                        ? "bg-neutral-50 border-primary-600 ring-1 ring-primary-600/20"
                        : "bg-white border-neutral-200/80 hover:border-neutral-300"
                    }`}
                  >
                    <div className="relative w-10 h-10 rounded-full overflow-hidden bg-neutral-100 shrink-0">
                      {member.avatarUrl ? (
                        <Image src={member.avatarUrl} alt="" fill sizes="40px" className="object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-base font-semibold text-neutral-600" aria-hidden>
                          {member.name.charAt(0)}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-semibold text-neutral-950">
                        {member.name}
                      </h3>
                      <p className="text-sm text-primary-600 font-medium">
                        {member.role}
                      </p>
                    </div>
                  </div>
                ))}

                <div className="pt-4 hidden lg:flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="btn btn-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Choisir la date & l’heure</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {step > 2 && (
              <p className="text-sm text-neutral-700">
                Avec :{" "}
                <strong className="text-neutral-900">
                  {selectedArtisan === "any"
                    ? "Sans préférence (premier disponible)"
                    : venue.staff.find((m) => m.id === selectedArtisan)?.name}
                </strong>
              </p>
            )}
          </div>

          {/* Étape 3 : Date & Créneau horaire dynamiques */}
          <div
            ref={(el) => {
              stepRefs.current[3] = el;
            }}
            className={`scroll-mt-4 p-6 rounded-2xl bg-white border transition-all ${
              step === 3
                ? "border-primary-600 shadow-sm"
                : "border-neutral-200/90"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-sm flex items-center justify-center font-bold">
                  3
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-950">
                  Date & heure du rendez-vous
                </h2>
              </div>
              {step > 3 && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-sm text-primary-600 hover:underline font-semibold cursor-pointer"
                >
                  Modifier
                </button>
              )}
            </div>

            {step === 3 && (
              <div className="space-y-6">
                {/* Sélecteur de jour */}
                <div>
                  <span className="text-sm text-neutral-500 font-semibold block mb-2">
                    Choisissez votre jour :
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {upcomingDays.map((d) => (
                      <button
                        key={d.dayCode}
                        type="button"
                        onClick={() => {
                          setSelectedDayCode(d.dayCode);
                          setSelectedTimeSlot("");
                        }}
                        className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                          selectedDayCode === d.dayCode
                            ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                            : "bg-white border-neutral-200/80 text-neutral-800 hover:border-neutral-300"
                        }`}
                      >
                        <span className="text-sm font-semibold capitalize block opacity-75">
                          {d.label}
                        </span>
                        <span className="text-sm font-semibold block mt-0.5">
                          {d.dayLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sélecteur de créneau horaire en direct */}
                <div>
                  <span className="text-sm text-neutral-500 font-semibold block mb-2">
                    Créneaux disponibles le {selectedDayInfo.dateLabel} :
                  </span>

                  {isLoadingSlots ? (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      <span className="h-10 rounded-xl bg-neutral-200 animate-pulse" />
                      <span className="h-10 rounded-xl bg-neutral-200 animate-pulse" />
                      <span className="h-10 rounded-xl bg-neutral-200 animate-pulse" />
                    </div>
                  ) : isSlotsError ? (
                    <div className="p-4 rounded-xl bg-white border border-neutral-200 text-center space-y-2">
                      <p className="text-sm text-neutral-600">
                        Impossible de charger les créneaux pour cette date.
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchSlots()}
                        className="btn btn-outline text-sm px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Réessayer</span>
                      </button>
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-center text-sm text-neutral-600">
                      Aucun créneau libre à cette date. Veuillez choisir un
                      autre jour.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {availableSlots.map((slot) => (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() => setSelectedTimeSlot(slot.time)}
                          className={`py-2 px-3 rounded-xl border text-sm font-semibold transition-all num cursor-pointer ${
                            selectedTimeSlot === slot.time
                              ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                              : "bg-white border-neutral-200/80 text-neutral-900 hover:border-neutral-300"
                          }`}
                        >
                          {slot.time}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 hidden lg:flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    disabled={!selectedTimeSlot}
                    className="btn btn-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Confirmer mes coordonnées</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {step > 3 && (
              <p className="text-sm text-neutral-700">
                Créneau :{" "}
                <strong className="text-neutral-900">
                  {selectedDayInfo.dateLabel} à {selectedTimeSlot}
                </strong>
              </p>
            )}
          </div>

          {/* Étape 4 : Coordonnées & Validation */}
          <div
            ref={(el) => {
              stepRefs.current[4] = el;
            }}
            className={`scroll-mt-4 p-6 rounded-2xl bg-white border transition-all ${
              step === 4
                ? "border-primary-600 shadow-sm"
                : "border-neutral-200/90"
            }`}
          >
            <div className="flex items-center gap-2.5 mb-4">
              <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-sm flex items-center justify-center font-bold">
                4
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-neutral-950">
                {isGift
                  ? "Vos coordonnées et le bénéficiaire"
                  : isHealth ? "Le patient et vos coordonnées" : "Vos coordonnées"}
              </h2>
            </div>

            {step === 4 && (
              <form id="booking-form" onSubmit={handleBookingSubmit} className="space-y-4">
                {submitError && (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {isGift && (
                  <div className="p-4 rounded-xl bg-secondary-50 border border-secondary-200/80 space-y-4">
                    <div className="flex items-center gap-2 text-secondary-900 font-bold text-sm">
                      <Gift className="w-4 h-4 text-secondary-600" />
                      <span>La personne à qui vous l’offrez</span>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                        Nom et prénom du bénéficiaire *
                      </label>
                      <input
                        type="text"
                        required
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Ex : Claire Dupont"
                        className="input"
                      />
                    </div>
                    {venue.clientNotes && (
                    <div>
                      <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                        Message que le salon lui transmettra (optionnel)
                      </label>
                      <textarea
                        rows={2}
                        value={giftMessage}
                        onChange={(e) => setGiftMessage(e.target.value)}
                        placeholder="Joyeux anniversaire ! Profite bien de ce moment de détente..."
                        className="textarea"
                      />
                    </div>
                    )}
                  </div>
                )}

                {isHealth && (
                  <>
                    <ChoicePair
                      legend="Ce rendez-vous est"
                      name="visit-type"
                      value={visitType}
                      options={[{ value: "FIRST", label: "Première visite" }, { value: "FOLLOW_UP", label: "Suivi" }]}
                      onChange={setVisitType}
                    />
                    <ChoicePair
                      legend="Pour qui ?"
                      name="patient"
                      value={isForRelative ? "RELATIVE" : "ME"}
                      options={[{ value: "ME", label: "Pour moi" }, { value: "RELATIVE", label: "Pour un proche" }]}
                      onChange={(v) => setIsForRelative(v === "RELATIVE")}
                    />
                    {isForRelative && (
                      <div>
                        <label htmlFor="patient-name" className="text-sm font-semibold text-neutral-900 mb-1 block">
                          Nom et prénom du patient *
                        </label>
                        <input id="patient-name" type="text" required maxLength={80} value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Ex : Louis Martin" className="input" />
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                    {isGift
                      ? "Votre nom et prénom *"
                      : isForRelative ? "Votre nom et prénom *" : "Nom et prénom complet *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Sophie Martin"
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                      Adresse e-mail (pour la confirmation)
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="sophie@exemple.fr"
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                      Numéro de mobile *
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="06 12 34 56 78"
                      className="input"
                    />
                  </div>
                </div>

                {venue.clientNotes && (
                  <div>
                    <label className="text-sm font-semibold text-neutral-900 mb-1 block">
                      Un mot pour le salon (optionnel)
                    </label>
                    <textarea
                      rows={2}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Une précision sur votre demande..."
                      className="textarea"
                    />
                  </div>
                )}

                {bookingShop && (
                  <BookingProductsPicker shop={bookingShop} value={chosenProducts} onChange={setChosenProducts} />
                )}

                <PaymentBreakdown onlineCents={onlineCents} salonCents={totalCents - onlineCents} productsCents={productsCents} isHealth={isHealth} />

                <div className="text-sm text-neutral-600 space-y-1">
                  <p>{cancellationTerms(venue.cancellationDelayHours, onlineCents > 0, availableSlots.find((s) => s.time === selectedTimeSlot)?.startTime, isHealth)}</p>
                  {isHealth && <p>N&apos;indiquez aucune information médicale ici : vous en parlerez en consultation. En cas d&apos;urgence, appelez le 15 ou le 112.</p>}
                  <p>
                    Vos coordonnées servent à gérer ce rendez-vous :{" "}
                    <Link href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-neutral-950">
                      confidentialité
                    </Link>
                    .
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full btn btn-primary hidden lg:inline-flex"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Confirmation en cours...
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {onlineCents > 0 ? `Continuer vers le paiement (${euros(onlineCents)})` : "Confirmer mon rendez-vous"}
                      </span>
                      <Check className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Colonne Droite : Récapitulatif collant */}
        <div className="lg:col-span-4 lg:sticky lg:top-32">
          <div className="p-6 rounded-2xl bg-white border border-neutral-200/90 shadow-2xs space-y-5">
            <div>
              {venue.image && (
                <div className="relative mb-4 h-32 rounded-xl overflow-hidden bg-neutral-100">
                  <Image src={venue.image} alt="" fill sizes="(max-width: 1024px) 100vw, 380px" className="object-cover" />
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-bold text-neutral-950">{venue.name}</h2>
                <Rating rating={venue.rating} count={venue.reviewCount} />
              </div>
              <p className="text-sm text-neutral-500">
                {venue.address}
              </p>
            </div>

            <div className="pt-4 border-t border-neutral-200/80 space-y-3">
              <div className="text-sm font-semibold text-neutral-900">
                {isHealth ? "Consultation choisie" : `Prestations choisies (${selectedServices.length})`} :
              </div>
              <div className="space-y-2">
                {selectedServices.map((s) => (
                  <div key={s.id} className="text-sm flex justify-between">
                    <span className="text-neutral-700">{s.name}</span>
                    <span className="font-bold text-neutral-950 num shrink-0">
                      {price(s.priceCents)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-200/80 space-y-2 text-sm text-neutral-600">
              <div className="flex items-center justify-between">
                <span>Durée estimée</span>
                <span className="font-semibold text-neutral-900 num">
                  {totalDuration} min
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Date & heure</span>
                <span className="font-semibold text-neutral-900">
                  {selectedTimeSlot ? `${selectedDayInfo.dayLabel}, ${selectedTimeSlot}` : "À choisir"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Avec</span>
                <span className="font-semibold text-neutral-900">
                  {selectedArtisan === "any"
                    ? "Sans préférence"
                    : venue.staff.find((m) => m.id === selectedArtisan)?.name}
                </span>
              </div>
            </div>

            {productLines.length > 0 && (
              <div className="pt-4 border-t border-neutral-200/80 space-y-2 text-sm">
                <div className="font-semibold text-neutral-900">Produits à emporter</div>
                {productLines.map((l) => (
                  <div key={l.product.id} className="flex justify-between gap-3">
                    <span className="text-neutral-700">
                      {l.quantity} × {l.product.name}
                    </span>
                    <span className="font-bold text-neutral-950 num shrink-0">{euros(l.unitPriceCents * l.quantity)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-neutral-200/80 flex items-center justify-between text-neutral-950">
              <span className="text-sm font-semibold">Total</span>
              <span className="text-2xl font-bold num">{euros(totalCents + productsCents)}</span>
            </div>
            {onlineCents > 0 && (
              <div className="flex items-center justify-between text-sm text-neutral-700">
                <span>{onlineCents < totalCents ? "Dont acompte en ligne" : "Dont payé en ligne"}</span>
                <span className="font-bold text-neutral-950 num">{euros(onlineCents)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Téléphone et tablette : le total et l'action suivante restent à portée de pouce */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-neutral-200 px-5 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-base font-bold text-neutral-950 num">{euros(totalCents + (step === 4 ? productsCents : 0))}</p>
          <p className="text-sm text-neutral-600 truncate num">
            {step === 3 && !selectedTimeSlot
              ? "Choisissez une heure"
              : step >= 3
                ? `${selectedDayInfo.dayLabel}, ${selectedTimeSlot}`
                : `${totalDuration} min`}
          </p>
        </div>
        {step === 4 ? (
          <button key="confirm" type="submit" form="booking-form" disabled={isSubmitting} className="btn btn-primary shrink-0">
            {isSubmitting ? "Un instant..." : onlineCents > 0 ? `Payer ${euros(onlineCents)}` : "Confirmer"}
          </button>
        ) : (
          <button
            key="next"
            type="button"
            onClick={() => setStep(step === 1 ? (allowStaffChoice ? 2 : 3) : step === 2 ? 3 : 4)}
            disabled={step === 1 ? selectedServices.length === 0 || needsTwoBookings : step === 3 && !selectedTimeSlot}
            className="btn btn-primary shrink-0"
          >
            {step === 1 && allowStaffChoice ? "Choisir la personne" : step === 3 ? "Continuer" : "Choisir l'heure"}
          </button>
        )}
      </div>
    </div>
  );
}
