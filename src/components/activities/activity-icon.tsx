import { Brush, Droplet, Eye, Hand, Heart, Home, LayoutGrid, Leaf, PenTool, PersonStanding, Scissors, ShoppingBag, Stethoscope, Store, Sun, type LucideIcon } from "lucide-react";
import type { ActivityIconId } from "@/modules/activities/icons";

/** Dessins propres à Prestalinea ; les autres viennent de lucide. */
const DRAWN: Partial<Record<ActivityIconId, React.ReactNode>> = {
  lotus: (
    <>
      <path d="M12 4.5c-1.6 2.8-1.6 6.8 0 9.5 1.6-2.7 1.6-6.7 0-9.5z" />
      <path d="M10.5 14C7 12.8 4.5 14.5 3.5 17c2.5 1 6.5.5 8.5-3z" />
      <path d="M13.5 14c3.5-1.2 6 .5 7 3-2.5 1-6.5.5-8.5-3z" />
      <path d="M7 11.5c-1.5-3.5 1-6 2.5-7.5.5 3 2.5 5.5 2.5 5.5" />
      <path d="M17 11.5c1.5-3.5-1-6-2.5-7.5-.5 3-2.5 5.5-2.5 5.5" />
    </>
  ),
  polish: (
    <>
      <rect x="10" y="3" width="4" height="6" rx="1" />
      <path d="M8 9h8a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-7a2 2 0 0 1 2-2z" />
      <line x1="9" y1="14" x2="15" y2="14" strokeWidth="1.2" strokeDasharray="1.5 1.5" />
    </>
  ),
  mustache: <path d="M4 14c2-4 5.5-3.5 8-1 2.5-2.5 6-3 8 1-2 2.5-5 2-8 0-3 2-6 2.5-8 0z" />,
};

const LUCIDE: Partial<Record<ActivityIconId, LucideIcon>> = { scissors: Scissors, leaf: Leaf, drop: Droplet, brush: Brush, eye: Eye, hand: Hand, pen: PenTool, heart: Heart, health: Stethoscope, spine: PersonStanding, sun: Sun, home: Home, store: Store };

export type CircleIconId = ActivityIconId | "all" | "products";

export function ActivityIcon({ id, className = "w-5 h-5" }: { id: CircleIconId; className?: string }) {
  const drawn = id !== "all" && id !== "products" && DRAWN[id];
  if (drawn) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
        {drawn}
      </svg>
    );
  }
  const Icon = id === "all" ? LayoutGrid : id === "products" ? ShoppingBag : LUCIDE[id] ?? Store;
  return <Icon className={className} strokeWidth={1.5} aria-hidden />;
}
