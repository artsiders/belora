"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarClock, CalendarPlus, CalendarX, PackageX, ShoppingBag, type LucideIcon } from "lucide-react";
import { LoadError } from "@/components/ui/load-error";
import { apiClient } from "@/lib/api-client";
import type { ProNotification, ProNotificationKind, ProNotifications } from "@/modules/pro/notifications.service";
import { formatDayTime } from "@/modules/shop/format";

const KEY = ["pro", "notifications"];

const ICONS: Record<ProNotificationKind, { icon: LucideIcon; className: string }> = {
  BOOKING_NEW: { icon: CalendarPlus, className: "bg-primary-50 text-primary-700" },
  BOOKING_CANCELLED: { icon: CalendarX, className: "bg-rose-50 text-rose-700" },
  ORDER_NEW: { icon: ShoppingBag, className: "bg-primary-50 text-primary-700" },
  ORDER_CANCELLED: { icon: PackageX, className: "bg-rose-50 text-rose-700" },
  ORDER_EXPIRED: { icon: PackageX, className: "bg-neutral-100 text-neutral-600" },
  TRIAL: { icon: CalendarClock, className: "bg-secondary-50 text-neutral-900" },
};

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 24 * 60) return `Il y a ${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (24 * 60));
  return days === 1 ? "Hier" : `Il y a ${days} jours`;
}

const isUnread = (n: ProNotification, seenAt: string | null) => !seenAt || n.at > seenAt;

function NotificationRow({ item: n, unread, timezone, onOpen }: { item: ProNotification; unread: boolean; timezone: string; onOpen: () => void }) {
  const { icon: Icon, className } = ICONS[n.kind];
  return (
    <li>
      <Link href={n.href} onClick={onOpen} className="flex gap-3 px-4 py-3 hover:bg-neutral-50 focus-visible:bg-neutral-50 transition-colors">
        <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${className}`}>
          <Icon className="w-4 h-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-neutral-950 ${unread ? "font-bold" : "font-medium"}`}>{n.title}</span>
          <span className="block text-neutral-700 truncate">{[n.clientName, n.detail].filter(Boolean).join(", ")}</span>
          {n.startTime && <span className="block text-neutral-700 first-letter:uppercase">{formatDayTime(n.startTime, timezone)}</span>}
          <span className="block text-neutral-500">{timeAgo(n.at)}</span>
        </span>
        {unread && (
          <span className="w-2 h-2 mt-1.5 rounded-full bg-primary-600 shrink-0">
            <span className="sr-only">Non lue</span>
          </span>
        )}
      </Link>
    </li>
  );
}

interface NotificationBellProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Cloche de l'espace pro : réservations, annulations et commandes reçues par le salon actif. */
export function NotificationBell({ isOpen, onOpenChange }: NotificationBellProps) {
  const queryClient = useQueryClient();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Repère de lecture au moment de l'ouverture, pour garder les points « non lue » visibles pendant la consultation
  const [seenAtOpen, setSeenAtOpen] = useState<string | null>();
  const lastMarked = useRef<string | null>(null);

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<ProNotifications>("/pro/notifications")).data,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
  const { mutate: markSeen } = useMutation({
    mutationFn: (seenAt: string) => apiClient.patch("/pro/notifications", { seenAt }),
    onMutate: async (seenAt) => {
      await queryClient.cancelQueries({ queryKey: KEY });
      queryClient.setQueryData<ProNotifications>(KEY, (old) => old && { ...old, seenAt });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  const items = data?.items ?? [];
  const unreadCount = items.filter((n) => isUnread(n, data?.seenAt ?? null)).length;
  const newestUnread = unreadCount > 0 ? items[0].at : null;
  const countLabel = unreadCount > 9 ? "9+" : String(unreadCount);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onOpenChange(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onOpenChange]);

  if (isOpen && data && seenAtOpen === undefined) setSeenAtOpen(data.seenAt);
  if (!isOpen && seenAtOpen !== undefined) setSeenAtOpen(undefined);

  // Panneau ouvert et liste affichée : tout est vu, y compris ce qui arrive pendant la lecture
  useEffect(() => {
    if (!isOpen) {
      lastMarked.current = null;
      return;
    }
    // Un seul essai par notification : en cas d'échec, la prochaine ouverture réessaiera
    if (!newestUnread || lastMarked.current === newestUnread) return;
    lastMarked.current = newestUnread;
    markSeen(newestUnread);
  }, [isOpen, newestUnread, markSeen]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        aria-expanded={isOpen}
        aria-label={unreadCount > 0 ? `Notifications, ${countLabel} non lue${unreadCount > 1 ? "s" : ""}` : "Notifications"}
        className="relative p-2 rounded-lg text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer"
      >
        <Bell className="w-4.5 h-4.5" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary-600 text-white text-xs font-bold flex items-center justify-center leading-none tabular-nums">
            {countLabel}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => onOpenChange(false)} />
          <section
            aria-label="Notifications du salon"
            className="fixed inset-x-4 top-16 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96 rounded-xl border border-neutral-200 bg-white shadow-xl z-50 text-sm overflow-hidden"
          >
            <h2 className="px-4 py-3 border-b border-neutral-100 text-sm font-bold text-neutral-950">Notifications</h2>
            {isPending ? (
              <div className="p-4 space-y-4" aria-busy="true" aria-label="Chargement des notifications">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-lg bg-neutral-100" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3.5 w-1/2 rounded bg-neutral-100" />
                      <div className="h-3.5 w-4/5 rounded bg-neutral-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isError && !data ? (
              <div className="p-3">
                <LoadError message="Notifications indisponibles." onRetry={() => refetch()} isRetrying={isFetching} />
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-neutral-600">
                Rien de nouveau depuis 30 jours. Les réservations, annulations et commandes de vos clients s&apos;afficheront ici.
              </p>
            ) : (
              <ul className="max-h-96 overflow-y-auto overscroll-contain divide-y divide-neutral-100">
                {items.map((n) => (
                  <NotificationRow key={n.id} item={n} unread={isUnread(n, seenAtOpen ?? null)} timezone={data!.timezone} onOpen={() => onOpenChange(false)} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
