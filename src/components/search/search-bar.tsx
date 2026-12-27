"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, MapPin, Scissors, Search, ShoppingBag, type LucideIcon } from "lucide-react";
import { DatePopover } from "@/components/ui/date-popover";
import { Select } from "@/components/ui/select";

const LABEL = "block text-sm font-semibold text-neutral-950 uppercase tracking-wide";
const INPUT = "w-full bg-transparent text-sm sm:text-base text-neutral-800 placeholder:text-neutral-400 focus:outline-none font-medium truncate";

function Field({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex-1 min-w-0 flex items-center gap-3 px-3.5 py-2 hover:bg-neutral-50 focus-within:bg-neutral-50 rounded-xl transition-colors">
      <Icon className="w-4 h-4 text-primary-600 shrink-0" aria-hidden />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

const Divider = () => <div className="hidden md:block w-px h-8 bg-neutral-200 shrink-0 mx-1" aria-hidden />;

export interface SearchBarProps {
  /** Des salons (lieu, prestation, date) ou des produits (ville, produit). */
  mode?: "venue" | "product";
  /** Sur une photo, ou sur le fond blanc d'une page. */
  surface?: "photo" | "page";
  initial?: { q?: string; place?: string; date?: string };
  /** Filtres déjà choisis ailleurs sur la page, conservés par la recherche. */
  keep?: Record<string, string | number | undefined>;
  cities?: string[];
  /** Remplace la saisie d'une prestation par le choix d'un métier. */
  activities?: { slug: string; name: string }[];
  placeholder?: string;
  calendarSide?: "top" | "bottom";
  /** Sur téléphone, une seule ligne qui s'ouvre au toucher. */
  collapsible?: boolean;
  /** Autres filtres actifs, rappelés sur cette ligne. */
  activeFilters?: string[];
  /** Filtres placés sous la barre ; repliés avec elle. */
  children?: React.ReactNode;
}

const shortDate = (day: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day));

/** La barre de recherche du site : la même partout, adaptée à la page. */
export function SearchBar({ mode = "venue", surface = "page", initial = {}, keep = {}, cities = [], activities, placeholder, calendarSide, collapsible = false, activeFilters = [], children }: SearchBarProps) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const [activity, setActivity] = useState("all");
  const [date, setDate] = useState(initial.date ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const isProduct = mode === "product";
  const action = isProduct ? "/products" : "/search";

  const summary = [initial.place, initial.q, initial.date && shortDate(initial.date), ...activeFilters].filter(Boolean).join(", ");
  const collapsed = collapsible && !isOpen ? "hidden md:block" : "";

  return (
    <>
    {collapsible && (
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={`${id}-form`}
        onClick={() => setIsOpen(!isOpen)}
        className="md:hidden w-full h-12 px-4 flex items-center gap-3 rounded-xl border border-neutral-200 bg-white shadow-xs text-sm font-semibold text-left cursor-pointer"
      >
        <Search className="w-4 h-4 text-primary-600 shrink-0" aria-hidden />
        <span className={`flex-1 truncate ${summary ? "text-neutral-950" : "text-neutral-600"}`}>{summary || (isProduct ? "Ville, produit" : "Ville, prestation, date")}</span>
        <ChevronDown className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
    )}
    <form
      id={`${id}-form`}
      action={action}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const params = new URLSearchParams();
        for (const [key, value] of new FormData(e.currentTarget)) if (typeof value === "string" && value.trim()) params.set(key, value.trim());
        setIsOpen(false);
        router.push(params.size ? `${action}?${params}` : action, { scroll: pathname !== action });
      }}
      className={`${collapsed} w-full max-w-4xl rounded-xl p-2 sm:p-2.5 ${surface === "photo" ? "bg-white/95 backdrop-blur-md" : "bg-white border border-neutral-200 shadow-xs"}`}
    >
      {Object.entries(keep).map(([name, value]) => value !== undefined && <input key={name} type="hidden" name={name} value={value} />)}
      <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-0">
        <Field icon={MapPin}>
          <label htmlFor={`${id}-place`} className={`${LABEL} cursor-pointer`}>
            Où ?
          </label>
          <input id={`${id}-place`} name={isProduct ? "city" : "location"} type="text" list={`${id}-cities`} autoComplete="off" maxLength={80} defaultValue={initial.place} placeholder={isProduct ? "Ville" : "Ville, code postal..."} className={INPUT} />
          <datalist id={`${id}-cities`}>
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Divider />
        <Field icon={isProduct ? ShoppingBag : Scissors}>
          {activities && !isProduct ? (
            <>
              <span className={LABEL}>Prestation</span>
              {activity !== "all" && <input type="hidden" name="category" value={activity} />}
              <Select aria-label="Prestation" variant="ghost" value={activity} onChange={setActivity} options={[{ value: "all", label: "Tous les métiers" }, ...activities.map((a) => ({ value: a.slug, label: a.name }))]} />
            </>
          ) : (
            <>
              <label htmlFor={`${id}-q`} className={`${LABEL} cursor-pointer`}>
                {isProduct ? "Produit" : "Prestation"}
              </label>
              <input id={`${id}-q`} name="q" type="text" maxLength={80} defaultValue={initial.q} placeholder={placeholder ?? (isProduct ? "Huile, marque, salon..." : "Soin, coupe, salon...")} className={INPUT} />
            </>
          )}
        </Field>
        {!isProduct && (
          <>
            <Divider />
            {date && <input type="hidden" name="date" value={date} />}
            <DatePopover side={calendarSide} value={date} onChange={setDate} />
          </>
        )}
        <div className="pt-1.5 md:pt-0 md:ps-2 shrink-0">
          <button type="submit" className="btn btn-primary btn-block md:h-15 gap-2">
            <Search className="w-4 h-4" aria-hidden />
            Rechercher
          </button>
        </div>
      </div>
    </form>
    {children && <div className={collapsed}>{children}</div>}
    </>
  );
}
