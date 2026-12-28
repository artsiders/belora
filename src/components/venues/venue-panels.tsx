import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { ProductTile } from "@/components/marketplace/product-tile";
import { formatCentsToEuros } from "@/lib/utils/money";
import { capitalize, HEALTH_SECTORS, venueWords } from "@/modules/health/health";
import type { PublicShop } from "@/modules/shop/shop.service";
import type { VenuePage } from "@/modules/venues/venue-page.service";

const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`);
const shortDate = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(d);

export function ServicesPanel({ venue }: { venue: VenuePage }) {
  const words = venueWords(venue.isHealth);
  if (venue.categories.length === 0) return <p className="text-base text-neutral-600">{`${capitalize(words.thisVenue)} n'a pas encore publié ses ${words.services}.`}</p>;
  return (
    <div className="space-y-9">
      {venue.categories.map((c) => (
        <section key={c.id}>
          <h2 className="text-lg font-bold text-neutral-950">{c.name}</h2>
          <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200">
            {c.services.map((s) => (
              <li key={s.id} className="py-4 flex items-start justify-between gap-4 sm:gap-6">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-neutral-950">{s.name}</h3>
                  <p className="mt-0.5 text-sm text-neutral-600 tabular-nums">
                    {duration(s.durationMinutes)} · <span className="font-semibold text-neutral-950">{formatCentsToEuros(s.priceCents, false)}</span>
                  </p>
                  {s.description && <p className="mt-1 text-sm text-neutral-600 max-w-prose">{s.description}</p>}
                </div>
                {venue.onlineBookingEnabled && (
                  <Link href={`/book/${venue.slug}?service=${s.id}`} aria-label={`Réserver ${s.name}`} className="btn btn-outline btn-sm shrink-0">
                    Réserver
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ProductsPanel({ shop, city }: { shop: PublicShop; city: string }) {
  const { settings, venue } = shop;
  const products = shop.products.slice(0, settings.venuePageCount);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="text-base text-neutral-600">Réservez en ligne, puis retirez et réglez au salon.</p>
        <Link href={`/venue/${venue.slug}/shop`} className="text-sm font-semibold text-primary-700 hover:underline underline-offset-4">
          {shop.products.length > products.length ? `Voir les ${shop.products.length} produits` : "Ouvrir la boutique"}
        </Link>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7">
        {products.map((p) => (
          <ProductTile key={p.id} showVenue={false} product={{ id: p.id, name: p.name, category: p.category, size: p.size, priceCents: p.priceCents, image: p.images[0] ?? null, maxQuantity: p.maxQuantity, venue: { slug: venue.slug, name: venue.name, city } }} />
        ))}
      </ul>
    </div>
  );
}

export function TeamPanel({ staff }: { staff: VenuePage["staff"] }) {
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-7">
      {staff.map((m) => (
        <li key={m.id} className="flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="relative w-16 h-16 shrink-0 rounded-full overflow-hidden bg-neutral-100 flex items-center justify-center text-lg font-semibold text-neutral-600" aria-hidden>
            {m.avatarUrl ? <Image src={m.avatarUrl} alt="" fill sizes="64px" className="object-cover" /> : m.name.charAt(0)}
          </span>
          <span className="min-w-0">
            <span className="block text-base font-semibold text-neutral-950">{m.name}</span>
            <span className="block text-sm text-neutral-600">{m.role}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ReviewsPanel({ reviews }: { reviews: VenuePage["reviews"] }) {
  return (
    <ul className="divide-y divide-neutral-200">
      {reviews.map((r) => (
        <li key={r.id} className="py-5 first:pt-0 space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-base font-semibold text-neutral-950">{r.author}</span>
            <time dateTime={r.createdAt.toISOString()} className="text-sm text-neutral-500">
              {new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(r.createdAt)}
            </time>
          </div>
          <div role="img" aria-label={`${r.rating} sur 5`} className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} className={`w-4 h-4 ${n <= r.rating ? "fill-primary-600 text-primary-600" : "fill-neutral-200 text-neutral-200"}`} aria-hidden />
            ))}
          </div>
          {r.comment && <p className="text-base text-neutral-700 max-w-prose">{r.comment}</p>}
          {r.reply && (
            <div className="mt-3 p-4 rounded-lg bg-neutral-50 text-sm text-neutral-700">
              <p className="font-semibold text-neutral-950">Réponse du salon</p>
              <p className="mt-0.5">{r.reply}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Ce qu'un patient vérifie avant de prendre rendez-vous ; une ligne vide ne s'affiche pas. */
function HealthFacts({ health }: { health: NonNullable<VenuePage["health"]> }) {
  const facts = [
    ["Spécialité", health.specialty],
    ["Tarifs", health.sector && HEALTH_SECTORS[health.sector]],
    ["Carte Vitale", health.vitaleCard ? "Acceptée" : "Non acceptée"],
    ["Langues parlées", health.languages],
    ["Accès", health.access],
    ["Numéro RPPS", health.rpps],
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <section className="md:col-span-2">
      <h2 className="text-lg font-bold text-neutral-950">Informations pratiques</h2>
      <dl className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="py-2.5 grid grid-cols-[8.5rem_minmax(0,1fr)] gap-4">
            <dt className="text-neutral-600">{label}</dt>
            <dd className="text-neutral-950">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function InfoPanel({ venue: v }: { venue: VenuePage }) {
  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date())).getUTCDay();
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
      {v.health && <HealthFacts health={v.health} />}
      {v.description && (
        <section className="md:col-span-2">
          <h2 className="text-lg font-bold text-neutral-950">{capitalize(venueWords(v.isHealth).theVenue)}</h2>
          <p className="mt-2 text-base text-neutral-700 max-w-prose whitespace-pre-line">{v.description}</p>
        </section>
      )}
      {v.hours.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-neutral-950">Horaires</h2>
          <dl className="mt-2 text-sm">
            {v.hours.map((h) => (
              <div key={h.dayOfWeek} className={`py-1.5 flex justify-between gap-4 ${h.dayOfWeek === today ? "font-semibold text-neutral-950" : "text-neutral-600"}`}>
                <dt>{h.day}</dt>
                <dd className="tabular-nums">{h.label}</dd>
              </div>
            ))}
          </dl>
          {v.closures.length > 0 && (
            <div className="mt-4 text-sm text-neutral-700">
              <h3 className="font-semibold text-neutral-950">Fermetures prévues</h3>
              <ul className="mt-1 space-y-1">
                {v.closures.map((c) => (
                  <li key={c.startDate.toISOString()}>
                    {c.startDate.getTime() === c.endDate.getTime() ? `Le ${shortDate(c.startDate)}` : `Du ${shortDate(c.startDate)} au ${shortDate(c.endDate)}`}
                    {c.label && ` (${c.label})`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      <section>
        <h2 className="text-lg font-bold text-neutral-950">Adresse et contact</h2>
        <div className="mt-2 space-y-2 text-sm text-neutral-700">
          <p>{v.address}</p>
          <p>
            <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(v.address)}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-700 hover:underline underline-offset-4">
              Voir sur la carte
            </a>
          </p>
          {v.phone && (
            <p>
              <a href={`tel:${v.phone.replace(/\s/g, "")}`} className="font-semibold text-primary-700 hover:underline underline-offset-4">
                {v.phone}
              </a>
            </p>
          )}
          {v.website && /^https?:\/\//.test(v.website) && (
            <p>
              <a href={v.website} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-primary-700 hover:underline underline-offset-4">
                Site web
              </a>
            </p>
          )}
        </div>
        <h2 className="mt-7 text-lg font-bold text-neutral-950">Annulation</h2>
        <p className="mt-2 text-sm text-neutral-700">{cancellationLabel(v.cancellationDelayHours)}</p>
      </section>
    </div>
  );
}

export function cancellationLabel(hours: number) {
  return hours === 0 ? "Gratuite à tout moment avant le rendez-vous." : `Gratuite jusqu'à ${hours % 24 === 0 && hours > 24 ? `${hours / 24} jours` : `${hours} h`} avant le rendez-vous.`;
}
