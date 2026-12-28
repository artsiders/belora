import { venueWords } from "@/modules/health/health";
import { euros } from "@/modules/shop/format";

interface PaymentBreakdownProps {
  /** Payé en ligne à la réservation. */
  onlineCents: number;
  /** Reste du rendez-vous, réglé au salon. */
  salonCents: number;
  productsCents: number;
  isPaid?: boolean;
  isHealth?: boolean;
}

function Row({ label, detail, cents, strong = false }: { label: string; detail: string; cents: number; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt>
        <span className={`block text-neutral-950 ${strong ? "font-bold" : "font-semibold"}`}>{label}</span>
        <span className="block text-neutral-600">{detail}</span>
      </dt>
      <dd className={`num shrink-0 font-bold ${strong ? "text-lg text-primary-700" : "text-neutral-950"}`}>{euros(cents)}</dd>
    </div>
  );
}

/** Qui paie quoi, et quand : le rendez-vous et les produits ne sont jamais confondus. */
export function PaymentBreakdown({ onlineCents, salonCents, productsCents, isPaid = false, isHealth }: PaymentBreakdownProps) {
  const { atVenue } = venueWords(isHealth);
  const hasDeposit = onlineCents > 0;
  return (
    <section className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-1 text-sm">
      {!hasDeposit && <p className="py-3 text-neutral-700 border-b border-neutral-200">{isHealth ? "Vous ne payez rien en ligne : la consultation se règle au cabinet." : "Ce salon ne demande pas d'acompte : vous ne payez rien en ligne."}</p>}
      <dl className="divide-y divide-neutral-200">
        {hasDeposit && (
          <Row strong label={isPaid ? "Payé en ligne" : "À payer maintenant"} detail={salonCents > 0 ? "Acompte pour votre rendez-vous" : "Votre rendez-vous, en totalité"} cents={onlineCents} />
        )}
        {salonCents > 0 && <Row label={`À régler ${atVenue}`} detail={hasDeposit ? "Reste de votre rendez-vous" : "Votre rendez-vous"} cents={salonCents} />}
        {productsCents > 0 && <Row label="À régler au salon" detail="Vos produits, quand vous les retirez" cents={productsCents} />}
      </dl>
    </section>
  );
}

/** Conditions d'annulation, avec le sort de l'acompte s'il y en a un. */
export function cancellationTerms(hours: number, hasOnlinePayment: boolean, startsAt?: string | null, isHealth?: boolean): string {
  const delay = hours % 24 === 0 && hours > 24 ? `${hours / 24} jours` : `${hours} h`;
  const isTooLate = !!startsAt && hours > 0 && new Date(startsAt).getTime() - Date.now() < hours * 3_600_000;
  if (isTooLate) {
    return hasOnlinePayment
      ? `Ce rendez-vous a lieu dans moins de ${delay} : si vous annulez, le salon garde la somme payée en ligne.`
      : `Ce rendez-vous a lieu dans moins de ${delay} : pour l'annuler, contactez ${venueWords(isHealth).theVenue}.`;
  }
  if (!hasOnlinePayment) return hours === 0 ? "Annulation gratuite à tout moment avant le rendez-vous." : `Annulation gratuite jusqu'à ${delay} avant le rendez-vous.`;
  return hours === 0
    ? "Vous êtes remboursé si vous annulez avant le rendez-vous."
    : `Vous êtes remboursé si vous annulez au moins ${delay} avant le rendez-vous. Ensuite, le salon garde la somme payée en ligne.`;
}
