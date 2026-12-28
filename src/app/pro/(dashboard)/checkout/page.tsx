"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, RefreshCw } from "lucide-react";
import { apiClient, type ApiErrorResponse } from "@/lib/api-client";
import type { ProOrder } from "@/modules/shop/orders.service";
import type { ProProduct } from "@/modules/pro/products.service";
import { CheckoutTerminal } from "@/components/pro-dashboard/checkout/checkout-terminal";
import { useVenueOrders } from "@/components/pro-dashboard/shop/shop-queries";
import { useAccess, useEstablishment } from "@/contexts/pro-establishment-context";
import { DailyClosingModal } from "@/components/pro-dashboard/checkout/daily-closing-modal";
import {
  ProService,
  ProStaffMember,
  ProClient,
  ProAppointment,
  ProSaleTicket,
} from "@/lib/data/pro-mock-data";

/** Clients attendus aujourd'hui, lus dans les rendez-vous et les commandes à remettre. */
function visitingClients(appointments: ProAppointment[], orders: ProOrder[]): ProClient[] {
  const people = [
    ...appointments.map((a) => ({ id: a.clientId, name: a.clientName, phone: a.clientPhone })),
    ...orders.map((o) => ({ id: o.customerId, name: o.clientName, phone: o.clientPhone })),
  ];
  const byId = new Map<string, ProClient>();
  for (const { id, name, phone } of people) {
    if (!id || byId.has(id)) continue;
    const [firstName, ...rest] = name.trim().split(/\s+/);
    byId.set(id, { id, firstName, lastName: rest.join(" "), phone, email: "", createdAt: "", lastVisit: "", totalVisits: 0, totalSpent: 0 });
  }
  return [...byId.values()];
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const appointmentId = searchParams.get("appointmentId");
  const orderId = searchParams.get("orderId");
  const { currentEstablishment } = useEstablishment();
  const { can } = useAccess();
  const queryClient = useQueryClient();

  const [isClosingModalOpen, setIsClosingModalOpen] = useState(false);

  // 1. Requête Prestations du salon
  const {
    data: services = [],
    isLoading: isServicesLoading,
    isError: isServicesError,
    refetch: refetchServices,
  } = useQuery<ProService[]>({
    queryKey: ["pro", "services"],
    queryFn: async () => {
      const res = await apiClient.get<{ services?: ProService[] }>("/pro/services");
      return Array.isArray(res.data?.services) ? res.data.services : [];
    },
    staleTime: 300_000,
  });

  // 1 bis. Produits en vente
  const { data: products = [], isLoading: isProductsLoading } = useQuery<ProProduct[]>({
    queryKey: ["pro", "products", "active"],
    queryFn: async () =>
      (await apiClient.get<{ products: ProProduct[] }>("/pro/products", { params: { active: 1 } })).data.products,
    staleTime: 30_000,
  });

  // 2. Requête Collaborateurs du salon
  const {
    data: staffList = [],
    isLoading: isStaffLoading,
    isError: isStaffError,
    refetch: refetchStaff,
  } = useQuery<ProStaffMember[]>({
    queryKey: ["pro", "staff"],
    queryFn: async () => {
      const res = await apiClient.get<{ staff?: ProStaffMember[] }>("/pro/staff");
      return Array.isArray(res.data?.staff) ? res.data.staff : [];
    },
    staleTime: 60_000,
  });

  // 3. Requête Clients CRM
  const {
    data: allClients = [],
    isLoading: isClientsLoading,
    refetch: refetchClients,
  } = useQuery<ProClient[]>({
    queryKey: ["pro", "clients"],
    enabled: can("CLIENTS"),
    queryFn: async () => {
      const res = await apiClient.get<{ clients?: ProClient[] }>("/pro/clients");
      return Array.isArray(res.data?.clients) ? res.data.clients : [];
    },
    staleTime: 60_000,
  });

  // 4. Requête Rendez-vous du jour
  const {
    data: appointmentsData,
    isLoading: isAppointmentsLoading,
    isError: isAppointmentsError,
    refetch: refetchAppointments,
  } = useQuery<{
    pendingAppointments: ProAppointment[];
    allTodayAppointments: ProAppointment[];
  }>({
    queryKey: ["pro", "checkout", "pending-appointments"],
    queryFn: async () => {
      const res = await apiClient.get<{
        pendingAppointments: ProAppointment[];
        allTodayAppointments: ProAppointment[];
      }>("/pro/checkout/pending-appointments");
      return res.data;
    },
    staleTime: 15_000,
  });

  // 5. Requête Résumé Journalier et Tickets émis
  const {
    data: dailySummary,
    isLoading: isSummaryLoading,
    refetch: refetchDailySummary,
  } = useQuery<{
    date: string;
    isClosed: boolean;
    totals: {
      totalTtc: number;
      totalHt: number;
      vatAmount: number;
      totalDeposits: number;
      totalCard: number;
      totalCash: number;
      ticketsCount: number;
    };
    tickets: ProSaleTicket[];
  }>({
    queryKey: ["pro", "checkout", "daily-summary"],
    queryFn: async () => {
      const res = await apiClient.get<{
        date: string;
        isClosed: boolean;
        totals: {
          totalTtc: number;
          totalHt: number;
          vatAmount: number;
          totalDeposits: number;
          totalCard: number;
          totalCash: number;
          ticketsCount: number;
        };
        tickets: ProSaleTicket[];
      }>("/pro/checkout/daily-summary");
      return res.data;
    },
    staleTime: 15_000,
  });

  // 6. Commandes en ligne à remettre : utiles à la caisse, jamais bloquantes si elles ne chargent pas
  const { data: openOrders, isLoading: isOrdersLoading } = useVenueOrders("open");
  // Sans accès au fichier clients, seuls ceux du jour et des commandes à remettre sont proposés
  const clients = can("CLIENTS") ? allClients : visitingClients(appointmentsData?.allTodayAppointments ?? [], openOrders?.orders ?? []);

  // Mutation création ticket de vente
  const createTicketMutation = useMutation({
    mutationFn: async (payload: Parameters<NonNullable<React.ComponentProps<typeof CheckoutTerminal>["onValidateCheckoutAction"]>>[0]) => {
      const res = await apiClient.post<{ ticket: ProSaleTicket }>(
        "/pro/checkout/tickets",
        payload
      );
      return res.data.ticket;
    },
    onSuccess: (newTicket) => {
      queryClient.invalidateQueries({ queryKey: ["pro", "checkout"] });
      queryClient.invalidateQueries({ queryKey: ["pro", "appointments"] });
      queryClient.invalidateQueries({ queryKey: ["pro", "clients"] });
      queryClient.invalidateQueries({ queryKey: ["pro", "products"] });
      queryClient.invalidateQueries({ queryKey: ["pro", "orders"] });
      toast.success(`Ticket #${newTicket.id} enregistré avec succès`);
    },
    onError: (err: ApiErrorResponse) => {
      toast.error(err.error || "Erreur lors de l'encaissement.");
    },
  });

  // Mutation clôture de caisse Z
  const dailyClosingMutation = useMutation({
    mutationFn: async (cashCounted: number) => {
      const res = await apiClient.post("/pro/checkout/daily-closing", {
        cashCounted,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pro", "checkout", "daily-summary"] });
      toast.success("Clôture journalière Z enregistrée");
    },
    onError: (err: ApiErrorResponse) => {
      toast.error(err.error || "Erreur lors de la clôture de caisse.");
    },
  });

  // Liste des rendez-vous prioritaires du jour (en attente en premier)
  const displayAppointments = appointmentsData?.allTodayAppointments || [];
  const tickets = dailySummary?.tickets || [];
  const totalDayRevenue = dailySummary?.totals.totalTtc || 0;
  const isClosed = dailySummary?.isClosed || false;

  // Gestion de l'état d'erreur conforme à AGENTS.md
  if (isServicesError || isStaffError || isAppointmentsError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-neutral-50 text-center">
        <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200/80 flex items-center justify-center text-rose-700 mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-neutral-900 mb-1">
          Impossible de charger le terminal de caisse
        </h3>
        <p className="text-sm text-neutral-600 max-w-md mb-6">
          Une erreur est survenue lors de la récupération des données de caisse ou des rendez-vous.
          Veuillez vérifier votre connexion et réessayez.
        </p>
        <button
          type="button"
          onClick={() => {
            refetchServices();
            refetchStaff();
            refetchClients();
            refetchAppointments();
            refetchDailySummary();
          }}
          className="btn btn-primary btn-sm flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Réessayer</span>
        </button>
      </div>
    );
  }

  // Tant que les données ne sont pas là, on n'affiche pas de faux « 0 prestation »
  if (isServicesLoading || isStaffLoading || isClientsLoading || isAppointmentsLoading || isProductsLoading || isSummaryLoading || isOrdersLoading) {
    return <CheckoutSkeleton />;
  }

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Terminal de Vente & Caisse POS avec Sidebar unifiée */}
      <CheckoutTerminal
        services={services}
        products={products}
        staffList={staffList}
        clients={clients}
        appointments={displayAppointments}
        initialAppointmentId={appointmentId}
        orders={openOrders?.orders}
        initialOrderId={orderId}
        serviceVatBps={currentEstablishment?.serviceVatRateBps}
        onTicketCompleted={(newTicket) => {
          queryClient.invalidateQueries({ queryKey: ["pro", "checkout"] });
        }}
        onValidateCheckoutAction={async (payload) => {
          return await createTicketMutation.mutateAsync(payload);
        }}
        isCheckoutLoading={createTicketMutation.isPending}
        tickets={tickets}
        totalDayRevenue={totalDayRevenue}
        onOpenClosingModal={() => setIsClosingModalOpen(true)}
      />

      {/* Modale Clôture de Caisse (Z) */}
      <DailyClosingModal
        isOpen={isClosingModalOpen}
        onClose={() => setIsClosingModalOpen(false)}
        tickets={tickets}
        staffList={staffList}
        isClosed={isClosed}
        isClosingLoading={dailyClosingMutation.isPending}
        onPerformClosing={(cashCounted) => {
          dailyClosingMutation.mutate(cashCounted);
        }}
      />
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="flex-1 flex gap-4 p-4 min-h-0" aria-busy="true" aria-label="Chargement de la caisse">
      <div className="hidden lg:block w-64 rounded-xl bg-white border border-neutral-200/90 p-4 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-neutral-100 animate-pulse" />
        ))}
      </div>
      <div className="flex-1 rounded-xl bg-white border border-neutral-200/90 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 rounded-lg bg-neutral-100 animate-pulse" />
        ))}
      </div>
      <div className="hidden lg:block w-80 xl:w-96 rounded-xl bg-white border border-neutral-200/90 p-4">
        <div className="h-full rounded-lg bg-neutral-100 animate-pulse" />
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutSkeleton />}>
      <CheckoutContent />
    </Suspense>
  );
}
