"use client";

import { useRef, useSyncExternalStore } from "react";

export interface VenueTab {
  id: string;
  label: string;
  count?: number;
  content: React.ReactNode;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Onglets de la fiche. Tout le contenu est dans la page (référencement) ; l'onglet ouvert suit l'adresse : #avis. */
export function VenueTabs({ tabs }: { tabs: VenueTab[] }) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const active = tabs.find((t) => t.id === hash)?.id ?? tabs[0]?.id;
  const listRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const select = (id: string) => {
    window.history.replaceState(window.history.state, "", `#${id}`);
    window.dispatchEvent(new Event("hashchange"));
    // Déjà loin dans la page : on revient au début du nouvel onglet
    const top = topRef.current;
    if (top && listRef.current && listRef.current.getBoundingClientRect().top > top.getBoundingClientRect().top + 1) top.scrollIntoView();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab.id);
    document.getElementById(`tab-${tab.id}`)?.focus();
  };

  return (
    <div>
      <div ref={topRef} className="scroll-mt-16.25" />
      <div ref={listRef} role="tablist" aria-label="Fiche de l'établissement" onKeyDown={onKeyDown} className="sticky top-16.25 z-20 bg-white border-b border-neutral-200 flex gap-6 sm:gap-8 overflow-x-auto no-scrollbar">
        {tabs.map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${t.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => select(t.id)}
              className={`h-13 shrink-0 border-b-2 text-base font-semibold transition-colors cursor-pointer ${isActive ? "border-primary-600 text-neutral-950" : "border-transparent text-neutral-600 hover:text-neutral-950"}`}
            >
              {t.label}
              {t.count !== undefined && <span className="ms-1.5 text-sm font-normal text-neutral-500 tabular-nums">{t.count}</span>}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} className="pt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
