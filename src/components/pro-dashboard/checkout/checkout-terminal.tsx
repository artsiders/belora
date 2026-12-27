"use client";

import React, { useState, useMemo } from "react";
import {
  CreditCard,
  Banknote,
  Receipt,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Search,
  User,
  ShoppingBag,
  Percent,
  Printer,
} from "lucide-react";
import {
  ProService,
  ProStaffMember,
  ProClient,
  ProAppointment,
  ProSaleTicket,
} from "@/lib/data/pro-mock-data";
import { FormSelect } from "@/components/pro-dashboard/ui/form-controls";
import { CheckoutSidebar } from "@/components/pro-dashboard/checkout/checkout-sidebar";
import type { ProProduct } from "@/modules/pro/products.service";
import type { ProOrder } from "@/modules/shop/orders.service";
import { euros } from "@/modules/shop/format";

export interface CartItem {
  id: string;
  title: string;
  type: "service" | "product";
  price: number;
  quantity: number;
  staffId: string;
  serviceId?: string;
  productId?: string;
  /** Produit d'une commande en ligne : quantité limitée à ce qui a été réservé. */
  orderLineId?: string;
  orderId?: string;
  maxQuantity?: number;
  vatRateBps?: number;
}

let itemCount = 0;
const newItemId = () => `item-${++itemCount}`;

const orderToCart = (order: ProOrder, staffId: string): CartItem[] =>
  order.lines.map((l) => ({
    id: `order-${l.id}`,
    title: l.name,
    type: "product",
    price: l.unitPriceCents / 100,
    quantity: l.quantity,
    staffId,
    orderLineId: l.id,
    orderId: order.id,
    maxQuantity: l.quantity,
    vatRateBps: l.vatRateBps,
  }));


interface CheckoutTerminalProps {
  services: ProService[];
  products: ProProduct[];
  staffList: ProStaffMember[];
  clients: ProClient[];
  appointments: ProAppointment[];
  initialAppointmentId?: string | null;
  /** Commandes en ligne à remettre. */
  orders?: ProOrder[];
  initialOrderId?: string | null;
  /** TVA des prestations du salon. */
  serviceVatBps?: number;
  onTicketCompleted: (ticket: ProSaleTicket) => void;
  tickets?: ProSaleTicket[];
  totalDayRevenue?: number;
  onOpenClosingModal?: () => void;
  isCheckoutLoading?: boolean;
  onValidateCheckoutAction?: (payload: {
    bookingId?: string | null;
    clientId?: string | null;
    clientName: string;
    items: Array<{ title: string; type: "service" | "product"; price: number; quantity: number; staffId?: string; serviceId?: string; productId?: string; orderLineId?: string }>;
    depositDeducted: number;
    discountPercent: number;
    paymentMethod: "card" | "cash" | "mixed";
    cardAmount?: number;
    cashAmount?: number;
  }) => Promise<ProSaleTicket>;
}

export function CheckoutTerminal({
  services,
  products,
  staffList,
  clients,
  appointments,
  initialAppointmentId,
  orders = [],
  initialOrderId,
  serviceVatBps = 2000,
  onTicketCompleted,
  tickets = [],
  totalDayRevenue = 0,
  onOpenClosingModal = () => {},
  isCheckoutLoading = false,
  onValidateCheckoutAction,
}: CheckoutTerminalProps) {
  // Client sélectionné
  const [selectedClientId, setSelectedClientId] = useState<string>(() => {
    if (initialAppointmentId) {
      const apt = appointments.find((a) => a.id === initialAppointmentId);
      if (apt?.clientId) return apt.clientId;
    }
    const order = orders.find((o) => o.id === initialOrderId);
    if (order?.customerId) return order.customerId;
    return clients[0]?.id || "cli-1";
  });
  const [isAnonymousClient, setIsAnonymousClient] = useState<boolean>(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<
    string | null
  >(appointments.some((a) => a.id === initialAppointmentId) ? initialAppointmentId! : null);
  const [mobileTab, setMobileTab] = useState<"client" | "catalog" | "ticket">("catalog");

  const ordersOf = (bookingId: string) => orders.filter((o) => o.booking?.id === bookingId && o.status !== "PENDING");

  const handleSelectAppointment = (apt: ProAppointment) => {
    setSelectedAppointmentId(apt.id);
    setSelectedClientId(apt.clientId);
    setIsAnonymousClient(false);
    setDepositDeducted(apt.depositPaid || 0);

    setCart([
      {
        id: newItemId(),
        title: apt.serviceName,
        type: "service",
        price: apt.price,
        quantity: 1,
        staffId: apt.staffId,
        serviceId: apt.serviceId,
      },
      ...ordersOf(apt.id).flatMap((o) => orderToCart(o, apt.staffId)),
    ]);
    setMobileTab("ticket");
  };

  // Panier
  const [cart, setCart] = useState<CartItem[]>(() => {
    const requested = orders.find((o) => o.id === initialOrderId);
    // Si un RDV est passé en paramètre
    if (initialAppointmentId) {
      const apt = appointments.find((a) => a.id === initialAppointmentId);
      if (apt) {
        return [
          {
            id: newItemId(),
            title: apt.serviceName,
            type: "service",
            price: apt.price,
            quantity: 1,
            staffId: apt.staffId,
            serviceId: apt.serviceId,
          },
          ...orders
            .filter((o) => o.id === initialOrderId || (o.booking?.id === apt.id && o.status !== "PENDING"))
            .flatMap((o) => orderToCart(o, apt.staffId)),
        ];
      }
    }
    return requested ? orderToCart(requested, staffList[0]?.id ?? "") : [];
  });

  // Acompte déjà perçu sur réservation en ligne
  const [depositDeducted, setDepositDeducted] = useState<number>(() => {
    if (initialAppointmentId) {
      const apt = appointments.find((a) => a.id === initialAppointmentId);
      return apt?.depositPaid || 0;
    }
    return 0;
  });

  // Remise
  const [discountPercent, setDiscountPercent] = useState<number>(0);

  // Mode de règlement
  const [paymentMethod, setPaymentMethod] = useState<
    "card" | "cash" | "mixed"
  >("card");
  const [cashGiven, setCashGiven] = useState<string>("");
  const [cardMixedAmount, setCardMixedAmount] = useState<string>("");
  const [cashMixedAmount, setCashMixedAmount] = useState<string>("");

  // Onglet catalogue
  const [catalogTab, setCatalogTab] = useState<"services" | "products">(
    "services"
  );
  const [searchCatalog, setSearchCatalog] = useState("");

  // Succès encaissement
  const [completedTicket, setCompletedTicket] =
    useState<ProSaleTicket | null>(null);

  // Calculs financiers
  const rawSubtotal = cart.reduce(
    (acc, item) => acc + item.price * item.quantity,
    0
  );
  const discountAmount = (rawSubtotal * discountPercent) / 100;
  const subtotalAfterDiscount = Math.max(0, rawSubtotal - discountAmount);
  const totalDue = Math.max(0, subtotalAfterDiscount - depositDeducted);

  // TVA estimée par ligne (le serveur recalcule le montant définitif)
  const vatOf = (ttc: number, bps: number) => ttc - ttc / (1 + bps / 10000);
  const vatAmount = Math.max(
    0,
    cart.reduce((acc, item) => {
      const bps = item.productId ? products.find((p) => p.id === item.productId)?.vatRateBps ?? 2000 : item.orderLineId ? item.vatRateBps ?? 2000 : serviceVatBps;
      return acc + vatOf((item.price * item.quantity * (100 - discountPercent)) / 100, bps);
    }, 0) - vatOf(Math.min(depositDeducted, subtotalAfterDiscount), serviceVatBps)
  );
  const subtotalHt = totalDue - vatAmount;

  // Monnaie à rendre si paiement espèces
  const cashGivenNum = parseFloat(cashGiven) || 0;
  const changeDue = Math.max(0, cashGivenNum - totalDue);

  const activeClient = useMemo(() => {
    if (isAnonymousClient) return null;
    return clients.find((c) => c.id === selectedClientId);
  }, [clients, selectedClientId, isAnonymousClient]);

  const waitingOrders = activeClient
    ? orders.filter((o) => o.customerId === activeClient.id && o.status !== "PENDING" && !cart.some((i) => i.orderId === o.id))
    : [];

  // Ajouter un élément au panier
  const handleAddItem = (
    title: string,
    type: "service" | "product",
    price: number,
    refId: string
  ) => {
    setCart((prev) => {
      // Un produit déjà au ticket : on augmente la quantité plutôt que d'ajouter une ligne
      const existing = type === "product" ? prev.find((i) => i.productId === refId) : undefined;
      if (existing) {
        return prev.map((i) => (i === existing ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          id: newItemId(),
          title,
          type,
          price,
          quantity: 1,
          staffId: staffList[0]?.id ?? "",
          ...(type === "product" ? { productId: refId } : { serviceId: refId }),
        },
      ];
    });
  };

  // Mettre à jour quantité
  const handleUpdateQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === itemId) {
            const newQty = Math.min(item.quantity + delta, item.maxQuantity ?? Infinity);
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Supprimer un élément
  const handleRemoveItem = (itemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== itemId));
  };

  // Modifier le collaborateur d'une ligne
  const handleUpdateStaff = (itemId: string, newStaffId: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, staffId: newStaffId } : item
      )
    );
  };

  // Valider l'encaissement
  const handleValidateCheckout = async () => {
    if (cart.length === 0) return;

    const primaryStaff = staffList.find((s) => s.id === cart[0].staffId) || staffList[0];
    const clientName = isAnonymousClient
      ? "Client de passage"
      : activeClient
      ? `${activeClient.firstName} ${activeClient.lastName}`
      : "Client";

    const payload = {
      bookingId: selectedAppointmentId || null,
      clientId: isAnonymousClient ? null : activeClient?.id || null,
      clientName,
      items: cart.map((i) => ({
        title: i.title,
        type: i.type,
        price: i.price,
        quantity: i.quantity,
        staffId: i.staffId,
        serviceId: i.serviceId,
        productId: i.productId,
        orderLineId: i.orderLineId,
      })),
      depositDeducted,
      discountPercent,
      paymentMethod,
      cardAmount:
        paymentMethod === "card"
          ? totalDue
          : paymentMethod === "mixed"
          ? parseFloat(cardMixedAmount) || 0
          : undefined,
      cashAmount:
        paymentMethod === "cash"
          ? totalDue
          : paymentMethod === "mixed"
          ? parseFloat(cashMixedAmount) || 0
          : undefined,
    };

    if (onValidateCheckoutAction) {
      try {
        const ticket = await onValidateCheckoutAction(payload);
        setCompletedTicket(ticket);
        onTicketCompleted(ticket);
      } catch {
        // Erreur déjà gérée par le toast de la mutation
      }
      return;
    }

    const newTicket: ProSaleTicket = {
      id: `tkt-${Date.now().toString().slice(-4)}`,
      date: new Date().toISOString().split("T")[0],
      time: new Date().toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      clientId: activeClient?.id || "anonymous",
      clientName,
      staffId: primaryStaff.id,
      staffName: primaryStaff.name,
      items: cart.map((i) => ({
        title: i.title,
        type: i.type,
        price: i.price,
        quantity: i.quantity,
      })),
      depositDeducted,
      subtotalHt,
      vatAmount,
      totalTtc: totalDue,
      paymentMethod,
      cardAmount:
        paymentMethod === "card"
          ? totalDue
          : paymentMethod === "mixed"
          ? parseFloat(cardMixedAmount) || 0
          : undefined,
      cashAmount:
        paymentMethod === "cash"
          ? totalDue
          : paymentMethod === "mixed"
          ? parseFloat(cashMixedAmount) || 0
          : undefined,
    };

    onTicketCompleted(newTicket);
    setCompletedTicket(newTicket);
  };

  // Réinitialiser après encaissement
  const handleResetForNewSale = () => {
    setCompletedTicket(null);
    setSelectedAppointmentId(null);
    setCart([]);
    setDepositDeducted(0);
    setDiscountPercent(0);
    setCashGiven("");
    setCardMixedAmount("");
    setCashMixedAmount("");
  };

  // --------------------------------------------------------------------------
  // VUE SUCCÈS APRÈS ENCAISSEMENT
  // --------------------------------------------------------------------------
  if (completedTicket) {
    return (
      <div className="max-w-xl mx-auto p-6 sm:p-8 my-8 bg-white rounded-xl border border-neutral-200 shadow-md text-center space-y-6">
        <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-neutral-950">
            Encaissement validé !
          </h2>
          <p className="text-sm sm:text-base text-neutral-600">
            Ticket #{completedTicket.id.toUpperCase()} • Règlements enregistrés
            avec succès.
          </p>
        </div>

        {/* Détails du ticket */}
        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 text-left space-y-3 text-sm">
          <div className="flex justify-between border-b border-neutral-200 pb-2 font-semibold text-neutral-900">
            <span>Client : {completedTicket.clientName}</span>
            <span>{completedTicket.time}</span>
          </div>

          <div className="space-y-1.5">
            {completedTicket.items.map((it, idx) => (
              <div key={idx} className="flex justify-between text-neutral-700">
                <span>
                  {it.quantity}x {it.title}
                </span>
                <span className="tabular-nums font-medium">
                  {(it.price * it.quantity).toFixed(2)} €
                </span>
              </div>
            ))}
          </div>

          {completedTicket.depositDeducted > 0 && (
            <div className="flex justify-between text-primary-700 pt-1 font-semibold">
              <span>Acompte déduit</span>
              <span className="tabular-nums">
                - {completedTicket.depositDeducted.toFixed(2)} €
              </span>
            </div>
          )}

          <div className="pt-2 border-t border-neutral-200 flex justify-between font-bold text-neutral-950 text-sm">
            <span>Total réglé en salon</span>
            <span className="tabular-nums">
              {completedTicket.totalTtc.toFixed(2)} €
            </span>
          </div>
        </div>

        {/* Actions d'impression et nouveau ticket */}
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-outline btn-sm flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimer le reçu</span>
          </button>
          <button
            type="button"
            onClick={handleResetForNewSale}
            className="btn btn-primary btn-sm"
          >
            Nouveau ticket de caisse
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // TERMINAL POS ACTIF (SIDEBAR 280PX + CATALOGUE + TICKET)
  // --------------------------------------------------------------------------
  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden min-h-0">
      {/* Sélecteur de vue mobile & tablette (< lg) */}
      <div className="lg:hidden flex items-center justify-between border-b border-neutral-200 bg-white p-2 shrink-0 gap-1.5 z-10">
        <button
          type="button"
          onClick={() => setMobileTab("client")}
          className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mobileTab === "client"
              ? "bg-primary-900 text-white"
              : "text-neutral-600 hover:bg-neutral-100"
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Client & RDV ({appointments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("catalog")}
          className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mobileTab === "catalog"
              ? "bg-primary-900 text-white"
              : "text-neutral-600 hover:bg-neutral-100"
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Catalogue</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("ticket")}
          className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mobileTab === "ticket"
              ? "bg-primary-900 text-white"
              : "text-neutral-600 hover:bg-neutral-100"
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Ticket ({cart.length})</span>
        </button>
      </div>

      {/* Sidebar Caisse & POS (Attribution Client, RDV du jour, Clôture Z) */}
      <CheckoutSidebar
        className={`${mobileTab === "client" ? "flex w-full" : "hidden"} lg:flex lg:w-72 xl:w-80`}
        clients={clients}
        selectedClientId={selectedClientId}
        onSelectClient={(id) => {
          setSelectedClientId(id);
          setIsAnonymousClient(false);
        }}
        isAnonymousClient={isAnonymousClient}
        onToggleAnonymous={setIsAnonymousClient}
        appointments={appointments}
        activeAppointmentId={selectedAppointmentId}
        onSelectAppointment={handleSelectAppointment}
        totalDayRevenue={totalDayRevenue}
        ticketsCount={tickets.length}
        onOpenClosingModal={onOpenClosingModal}
      />

      {/* Zone Centrale & Droite : Catalogue + Ticket POS */}
      <div className={`flex-1 ${mobileTab === "client" ? "hidden lg:flex" : "flex"} flex-col lg:flex-row gap-4 p-3 sm:p-4 lg:p-6 overflow-hidden bg-neutral-50/40 min-h-0`}>
        {/* Colonne Centre : Catalogue de Vente (Prestations vs Produits) */}
        <div className={`flex-1 flex flex-col p-4 sm:p-5 rounded-xl bg-white border border-neutral-200/90 shadow-2xs overflow-hidden min-h-0 ${mobileTab === "ticket" ? "hidden lg:flex" : "flex"}`}>
          {/* Navigation Catalogue */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200">
            <div className="inline-flex p-1 rounded-lg bg-neutral-100 text-sm font-semibold">
              <button
                type="button"
                onClick={() => setCatalogTab("services")}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  catalogTab === "services"
                    ? "bg-white text-neutral-950 shadow-2xs font-bold"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                Prestations ({services.length})
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab("products")}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  catalogTab === "products"
                    ? "bg-white text-neutral-950 shadow-2xs font-bold"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                Produits ({products.length})
              </button>
            </div>

            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
              <input
                type="text"
                placeholder="Filtrer le catalogue..."
                value={searchCatalog}
                onChange={(e) => setSearchCatalog(e.target.value)}
                className="input input-sm w-full sm:w-48 ps-8"
              />
            </div>
          </div>

          {/* Grille des articles du catalogue */}
          <div className="flex-1 overflow-y-auto pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 custom-scrollbar">
            {catalogTab === "services" ? (
              services
                .filter((s) =>
                  s.name.toLowerCase().includes(searchCatalog.toLowerCase())
                )
                .map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() =>
                      handleAddItem(srv.name, "service", srv.priceEuros, srv.id)
                    }
                    className="p-3.5 rounded-lg border border-neutral-200/90 hover:border-primary-600/80 bg-white hover:bg-neutral-50/50 text-left transition-all flex flex-col justify-between gap-2 shadow-2xs cursor-pointer group"
                  >
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-neutral-950 group-hover:text-primary-700 transition-colors">
                        {srv.name}
                      </h4>
                      <p className="text-sm text-neutral-500 mt-0.5">
                        {srv.durationMinutes} min
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-neutral-100">
                      <span className="text-sm font-bold text-neutral-950 tabular-nums">
                        {srv.priceEuros.toFixed(2)} €
                      </span>
                      <span className="text-xs font-semibold text-primary-700 flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter</span>
                      </span>
                    </div>
                  </button>
                ))
            ) : (
              products.length === 0 ? (
                <div className="sm:col-span-2 py-10 text-center text-sm text-neutral-500">
                  <ShoppingBag className="w-6 h-6 mx-auto text-neutral-300 mb-2" />
                  <p>Aucun produit en vente pour le moment.</p>
                  <a href="/pro/settings/products" className="text-primary-700 font-semibold underline underline-offset-2">
                    Ajouter mes produits
                  </a>
                </div>
              ) : (
              products.filter((p) =>
                p.name.toLowerCase().includes(searchCatalog.toLowerCase())
              ).map((prd) => {
                const inCart = cart.find((i) => i.productId === prd.id)?.quantity ?? 0;
                const soldOut = prd.stock !== null && prd.stock - inCart <= 0;
                return (
                <button
                  key={prd.id}
                  type="button"
                  disabled={soldOut}
                  onClick={() =>
                    handleAddItem(prd.name, "product", prd.priceCents / 100, prd.id)
                  }
                  className="p-3.5 rounded-lg border border-neutral-200/90 hover:border-primary-600/80 bg-white hover:bg-neutral-50/50 text-left transition-all flex flex-col justify-between gap-2 shadow-2xs cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-neutral-200/90"
                >
                  <div className="flex items-start gap-2">
                    <ShoppingBag className="w-4 h-4 text-neutral-400 mt-0.5 shrink-0" />
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-neutral-950 group-hover:text-primary-700 transition-colors">
                        {prd.name}
                      </h4>
                      <p className="text-sm text-neutral-500">
                        {[prd.brand, prd.category].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-neutral-100">
                    <span className="text-sm font-bold text-neutral-950 tabular-nums">
                      {(prd.priceCents / 100).toFixed(2)} €
                    </span>
                    {prd.stock !== null && (
                      <span className={`text-xs tabular-nums ${prd.isLowStock ? "text-amber-700 font-semibold" : "text-neutral-500"}`}>
                        {soldOut ? "Rupture" : `${prd.stock - inCart} en stock`}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-primary-700 flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </span>
                  </div>
                </button>
                );
              }))
            )}
          </div>
        </div>

        {/* =====================================================================
            COLONNE DROITE : TICKET DE CAISSE EN COURS & RÈGLEMENT (POS)
            ===================================================================== */}
        <div className={`w-full lg:w-80 xl:w-96 flex flex-col p-4 sm:p-5 rounded-xl bg-white border border-neutral-200/90 shadow-2xs overflow-hidden shrink-0 min-h-0 ${mobileTab === "catalog" ? "hidden lg:flex" : "flex"}`}>
        {/* Header Ticket */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary-700" />
            <h3 className="font-bold text-sm text-neutral-950">
              Ticket en cours
            </h3>
          </div>
          <span className="text-sm text-neutral-500 tabular-nums">
            {cart.length} article{cart.length > 1 ? "s" : ""}
          </span>
        </div>

        {/* Commandes en ligne du client, à remettre pendant ce passage */}
        {waitingOrders.map((o) => (
          <div key={o.id} className="mt-3 p-3 rounded-lg border border-primary-200 bg-primary-50 flex items-center justify-between gap-3 text-sm">
            <p className="text-neutral-800">
              Commande à remettre
              <span className="block font-semibold text-neutral-950">{euros(o.totalCents)}</span>
            </p>
            <button type="button" className="btn btn-outline btn-xs" onClick={() => setCart((prev) => [...prev, ...orderToCart(o, staffList[0]?.id ?? "")])}>
              Ajouter au ticket
            </button>
          </div>
        ))}

        {/* Lignes du panier */}
        <div className="flex-1 overflow-y-auto py-3 space-y-3 custom-scrollbar">
          {cart.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 space-y-2">
              <ShoppingBag className="w-8 h-8 mx-auto text-neutral-300" />
              <p className="text-sm">Le ticket de caisse est vide.</p>
              <p className="text-sm text-neutral-400">
                Sélectionnez une prestation ou un produit à gauche.
              </p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h5 className="font-bold text-sm text-neutral-950 truncate">
                      {item.title}
                    </h5>
                    <span className="text-xs text-neutral-500 uppercase tracking-wider font-medium">
                      {item.type === "service" ? "Prestation" : item.orderLineId ? "Commande en ligne" : "Produit"}
                    </span>
                  </div>
                  <span className="font-bold text-sm tabular-nums text-neutral-950 shrink-0">
                    {(item.price * item.quantity).toFixed(2)} €
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
                  {/* Attribution praticien pour commission/traçabilité */}
                  <div className="w-48">
                    <FormSelect
                      size="sm"
                      value={item.staffId}
                      onChange={(e) =>
                        handleUpdateStaff(item.id, e.target.value)
                      }
                      options={staffList.map((st) => ({
                        value: st.id,
                        label: st.name,
                        sublabel: st.role,
                        avatarInitials: st.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase(),
                      }))}
                    />
                  </div>

                  {/* Contrôles Quantité */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(item.id, -1)}
                      className="w-6 h-6 rounded border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center tabular-nums font-semibold text-sm">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(item.id, 1)}
                      disabled={item.quantity >= (item.maxQuantity ?? Infinity)}
                      aria-label="Augmenter la quantité"
                      className="w-6 h-6 rounded border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 rounded text-neutral-400 hover:text-rose-700 ml-1"
                      aria-label="Supprimer la ligne"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pied du Ticket : Remise, Acompte, Total & Mode de paiement */}
        <div className="pt-3 border-t border-neutral-200 space-y-3 shrink-0">
          {/* Ligne Remise & Acompte */}
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-neutral-600 font-medium">
              <span>Sous-total articles</span>
              <span className="tabular-nums font-bold text-neutral-900">
                {rawSubtotal.toFixed(2)} €
              </span>
            </div>

            {/* Remise éventuelle */}
            <div className="flex items-center justify-between text-neutral-600 font-medium">
              <span className="flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 text-neutral-400" />
                <span>Remise commerciale</span>
              </span>
              <div className="flex items-center gap-1.5">
                {[10, 20, 30].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() =>
                      setDiscountPercent(discountPercent === pct ? 0 : pct)
                    }
                    className={`px-2 py-0.5 rounded-md text-xs font-semibold border transition-all cursor-pointer ${
                      discountPercent === pct
                        ? "bg-primary-600 text-white border-primary-600 shadow-2xs font-bold"
                        : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    -{pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Déduction Acompte Stripe Connect */}
            {depositDeducted > 0 && (
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-primary-50/70 border border-primary-200/80 text-primary-900 text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary-700" />
                  <span>Acompte payé en ligne</span>
                </span>
                <div className="flex items-center gap-1">
                  <span className="tabular-nums font-bold">
                    - {depositDeducted.toFixed(2)} €
                  </span>
                  <button
                    type="button"
                    onClick={() => setDepositDeducted(0)}
                    className="text-xs underline ml-2 cursor-pointer text-neutral-500 hover:text-rose-700"
                  >
                    Retirer
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Grand Total */}
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/90 flex items-center justify-between">
            <div>
              <span className="text-xs uppercase font-bold text-neutral-500 block tracking-wider">
                Reste à régler au salon
              </span>
              <span className="text-xs text-neutral-400 font-medium">
                dont TVA : {vatAmount.toFixed(2)} €
              </span>
            </div>
            <span className="font-extrabold text-2xl sm:text-3xl tabular-nums text-neutral-950">
              {totalDue.toFixed(2)} €
            </span>
          </div>

          {/* Moyens de règlement */}
          <div className="space-y-2">
            <span className="text-sm font-bold text-neutral-700 uppercase tracking-wider block">
              Moyen de règlement
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("card")}
                className={`py-2 px-2.5 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  paymentMethod === "card"
                    ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                    : "bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-50"
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Carte CB</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("cash")}
                className={`py-2 px-2.5 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  paymentMethod === "cash"
                    ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                    : "bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-50"
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Espèces</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("mixed")}
                className={`py-2 px-2.5 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  paymentMethod === "mixed"
                    ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                    : "bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-50"
                }`}
              >
                <span>Mixte</span>
              </button>
            </div>

            {/* Calcul de la monnaie si Espèces */}
            {paymentMethod === "cash" && (
              <div className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/80 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Montant reçu :</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex : 50.00"
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value)}
                    className="input input-sm w-28 text-right font-semibold tabular-nums"
                  />
                </div>
                {cashGivenNum > 0 && (
                  <div className="flex items-center justify-between pt-1 border-t border-neutral-200 font-bold">
                    <span className="text-neutral-800">Monnaie à rendre :</span>
                    <span className="text-primary-800 text-sm tabular-nums">
                      {changeDue.toFixed(2)} €
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Détail mixte */}
            {paymentMethod === "mixed" && (
              <div className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/80 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Montant Carte CB :</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex : 30.00"
                    value={cardMixedAmount}
                    onChange={(e) => setCardMixedAmount(e.target.value)}
                    className="input input-sm w-28 text-right font-semibold tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Montant Espèces :</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex : 20.00"
                    value={cashMixedAmount}
                    onChange={(e) => setCashMixedAmount(e.target.value)}
                    className="input input-sm w-28 text-right font-semibold tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bouton Principal de Validation */}
          <button
            type="button"
            onClick={handleValidateCheckout}
            disabled={cart.length === 0}
            className="btn btn-primary btn-lg w-full"
          >
            <span>Valider et encaisser {totalDue.toFixed(2)} €</span>
          </button>
        </div>
      </div>
    </div>

    {/* Barre d'action rapide mobile vers le panier */}
    {cart.length > 0 && mobileTab === "catalog" && (
      <div className="lg:hidden p-3 bg-white border-t border-neutral-200 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab("ticket")}
          className="btn btn-primary btn-sm w-full flex items-center justify-between"
        >
          <span>Voir le ticket ({cart.length} article{cart.length > 1 ? "s" : ""})</span>
          <span className="font-bold tabular-nums">{totalDue.toFixed(2)} € &rarr;</span>
        </button>
      </div>
    )}
  </div>
);
}
