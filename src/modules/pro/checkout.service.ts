import { occupyingBookingWhere, paidOnlineCents } from "@/modules/booking/online-payment";
import { serviceVatRate } from "@/modules/activities/activity.service";
import { db } from "@/lib/db";
import { BookingStatus, PaymentStatus, PaymentMethod } from "@prisma/client";
import {
  createUtcDateFromLocal,
  formatUtcToLocalParts,
} from "@/modules/availability/time-utils";
import {
  CreateSaleTicketInput,
  DailyClosingInput,
} from "@/lib/validations/checkout.schema";
import { ProSaleTicket, ProAppointment } from "@/lib/data/pro-mock-data";
import { lockVenue, moveStock } from "@/modules/shop/stock.service";
import { collectOrders } from "@/modules/shop/collect";

/**
 * Mappe le mode de règlement de l'interface vers l'enum Prisma.
 */
function mapPaymentMethodToPrisma(method: "card" | "cash" | "mixed"): PaymentMethod {
  switch (method) {
    case "card":
      return PaymentMethod.CARD_TERMINAL;
    case "cash":
      return PaymentMethod.CASH;
    case "mixed":
      return PaymentMethod.MIXED;
  }
}

/**
 * Mappe l'enum Prisma vers la chaîne de l'interface.
 */
function mapPaymentMethodToPro(method: PaymentMethod): "card" | "cash" | "mixed" {
  switch (method) {
    case PaymentMethod.CARD_TERMINAL:
    case PaymentMethod.CARD_ONLINE:
      return "card";
    case PaymentMethod.CASH:
      return "cash";
    case PaymentMethod.MIXED:
      return "mixed";
  }
}

/**
 * Récupère les rendez-vous du jour en attente d'encaissement ou déjà encaissés.
 */
export async function getPendingAppointments(
  venueId: string,
  dateStr?: string
): Promise<{
  pendingAppointments: ProAppointment[];
  allTodayAppointments: ProAppointment[];
}> {
  const targetDate = dateStr || formatUtcToLocalParts(new Date()).date;
  const rangeStart = createUtcDateFromLocal(targetDate, 0);
  const rangeEnd = createUtcDateFromLocal(targetDate, 23 * 60 + 59);

  const items = await db.bookingItem.findMany({
    where: {
      booking: {
        venueId,
        ...occupyingBookingWhere(),
      },
      startTime: {
        gte: rangeStart,
        lte: rangeEnd,
      },
    },
    include: {
      booking: {
        include: {
          customer: true,
          saleTickets: true,
        },
      },
      service: true,
      staff: true,
      resource: true,
    },
    orderBy: {
      startTime: "asc",
    },
  });

  const allTodayAppointments: ProAppointment[] = items.map((item) => {
    const { date, time: startTimeStr } = formatUtcToLocalParts(item.startTime);
    const { time: endTimeStr } = formatUtcToLocalParts(item.endTime);

    return {
      id: item.booking.id,
      clientId: item.booking.customerId || item.booking.customer?.id || "",
      clientName: item.booking.clientName,
      clientPhone: item.booking.clientPhone,
      clientEmail: item.booking.clientEmail || "",
      serviceId: item.serviceId,
      serviceName: item.service.name,
      staffId: item.staffId,
      staffName: item.staff.name,
      resourceId: item.resourceId || undefined,
      resourceName: item.resource?.name || undefined,
      date,
      startTime: startTimeStr,
      endTime: endTimeStr,
      price: item.priceCents / 100,
      depositPaid: paidOnlineCents(item.booking) / 100,
      status: item.booking.status.toLowerCase() as ProAppointment["status"],
      isRecurring: (item.booking.customer?.totalVisits ?? 0) > 1,
      notes: item.booking.notes || undefined,
    };
  });

  // Rendez-vous en attente de caisse (non encore associés à un ticket de caisse)
  const pendingAppointments = allTodayAppointments.filter((apt) => {
    const item = items.find((i) => i.booking.id === apt.id);
    return !item?.booking.saleTickets || item.booking.saleTickets.length === 0;
  });

  return { pendingAppointments, allTodayAppointments };
}

/**
 * Crée un ticket de vente certifié avec calcul TVA, déduction d'acompte et mise à jour du statut du RDV.
 */
export async function createSaleTicketTransaction(
  input: CreateSaleTicketInput & { venueId: string }
): Promise<ProSaleTicket> {
  const { venueId, items, paymentMethod } = input;

  if (!items || items.length === 0) {
    throw new Error("Le panier de caisse ne peut pas être vide.");
  }

  // 1. Prix et TVA des produits lus en base (jamais ceux envoyés par le navigateur)
  // Une ligne de commande boutique garde le prix accepté par le client, même si le produit a changé depuis.
  const orderLineIds = items.map((i) => i.orderLineId).filter((id): id is string => Boolean(id));
  if (new Set(orderLineIds).size !== orderLineIds.length) throw new Error("Une ligne de commande figure deux fois sur le ticket.");
  const orderLines = orderLineIds.length
    ? await db.productOrderLine.findMany({ where: { id: { in: orderLineIds }, order: { venueId } } })
    : [];
  const orderLineById = new Map(orderLines.map((l) => [l.id, l]));

  const productIds = [...new Set(items.filter((i) => !i.orderLineId).map((i) => i.productId).filter((id): id is string => Boolean(id)))];
  const products = productIds.length
    ? await db.product.findMany({ where: { id: { in: productIds }, venueId } })
    : [];
  const productById = new Map(products.map((p) => [p.id, p]));

  const venue = await db.venue.findUniqueOrThrow({ where: { id: venueId }, select: { serviceVatRateBps: true, activity: { select: { vatRateBps: true } } } });
  const serviceVatBps = serviceVatRate(venue);

  const resolvedLines = items.map((item) => {
    if (item.orderLineId) {
      const orderLine = orderLineById.get(item.orderLineId);
      if (!orderLine) throw new Error(`La commande de « ${item.title} » est introuvable.`);
      if (item.quantity > orderLine.quantity) {
        throw new Error(`« ${orderLine.name} » : ${orderLine.quantity} commandé(s). Ajoutez le reste depuis le catalogue.`);
      }
      return {
        type: "PRODUCT" as const,
        label: orderLine.name,
        productId: orderLine.productId,
        orderLineId: orderLine.id as string | null,
        serviceId: null,
        staffId: item.staffId || null,
        quantity: item.quantity,
        unitPriceCents: orderLine.unitPriceCents,
        vatRateBps: orderLine.vatRateBps,
      };
    }
    if (item.type === "product") {
      const product = item.productId ? productById.get(item.productId) : undefined;
      if (!product || !product.isActive) {
        throw new Error(`Le produit « ${item.title} » n'est plus disponible.`);
      }
      return {
        type: "PRODUCT" as const,
        label: product.name,
        productId: product.id,
        orderLineId: null,
        serviceId: null,
        staffId: item.staffId || null,
        quantity: item.quantity,
        unitPriceCents: product.priceCents,
        vatRateBps: product.vatRateBps,
      };
    }
    return {
      type: "SERVICE" as const,
      label: item.title,
      productId: null,
      orderLineId: null,
      serviceId: item.serviceId || null,
      staffId: item.staffId || null,
      quantity: item.quantity,
      unitPriceCents: Math.round(item.price * 100),
      vatRateBps: serviceVatBps,
    };
  });

  const rawSubtotalCents = resolvedLines.reduce((acc, l) => acc + l.unitPriceCents * l.quantity, 0);
  const discountPercent = Math.min(100, Math.max(0, input.discountPercent || 0));
  const lines = resolvedLines.map((l) => ({
    ...l,
    totalTtcCents: Math.round((l.unitPriceCents * l.quantity * (100 - discountPercent)) / 100),
  }));
  const subtotalAfterDiscountCents = lines.reduce((acc, l) => acc + l.totalTtcCents, 0);

  const depositDeductedCents = Math.min(
    Math.round((input.depositDeducted || 0) * 100),
    subtotalAfterDiscountCents
  );
  if (depositDeductedCents > 0) {
    // Seule une somme vraiment payée en ligne se déduit du ticket
    const linked = input.bookingId
      ? await db.booking.findFirst({ where: { id: input.bookingId, venueId }, select: { depositCents: true, paymentStatus: true } })
      : null;
    if (!linked || depositDeductedCents > paidOnlineCents(linked)) {
      throw new Error("Cet acompte n'a pas été payé en ligne. Rechargez la page, puis encaissez le montant complet.");
    }
  }
  const totalTtcCents = subtotalAfterDiscountCents - depositDeductedCents;

  // TVA par ligne selon son taux ; l'acompte (prestation) a déjà été facturé en ligne
  const vatOf = (ttc: number, bps: number) => ttc - Math.round(ttc / (1 + bps / 10000));
  const vatAmountCents = Math.max(
    0,
    lines.reduce((acc, l) => acc + vatOf(l.totalTtcCents, l.vatRateBps), 0) - vatOf(depositDeductedCents, serviceVatBps)
  );
  const subtotalHtCents = totalTtcCents - vatAmountCents;

  // Ventilation des montants réglés
  let cardAmountCents = 0;
  let cashAmountCents = 0;

  if (paymentMethod === "card") {
    cardAmountCents = totalTtcCents;
  } else if (paymentMethod === "cash") {
    cashAmountCents = totalTtcCents;
  } else if (paymentMethod === "mixed") {
    cardAmountCents = Math.round((input.cardAmount || 0) * 100);
    cashAmountCents = Math.round((input.cashAmount || 0) * 100);

    const totalMixedCents = cardAmountCents + cashAmountCents;
    if (Math.abs(totalMixedCents - totalTtcCents) > 10) {
      // Tolérance minime de 10 centimes pour arrondi
      throw new Error(
        `Le total des règlements mixte (${(totalMixedCents / 100).toFixed(
          2
        )} €) ne correspond pas au montant dû (${(totalTtcCents / 100).toFixed(2)} €).`
      );
    }
  }

  // 2. Numérotation séquentielle certifiée
  const currentYear = new Date().getFullYear();
  const prismaPaymentMethod = mapPaymentMethodToPrisma(paymentMethod);

  // 3. Exécution transactionnelle
  const ticket = await db.$transaction(async (tx) => {
    // Verrou par établissement : deux encaissements simultanés n'obtiennent pas le même numéro
    await lockVenue(tx, venueId);
    const ticketCount = await tx.saleTicket.count({ where: { venueId } });
    const ticketNumber = `TC-${currentYear}-${venueId.slice(-4).toUpperCase()}-${String(ticketCount + 1).padStart(4, "0")}`;

    if (input.bookingId) {
      const alreadyPaid = await tx.saleTicket.count({ where: { bookingId: input.bookingId, venueId } });
      if (alreadyPaid > 0) throw new Error("Ce rendez-vous a déjà été encaissé.");
    }

    // A. Création du ticket de vente et de son détail
    const createdTicket = await tx.saleTicket.create({
      data: {
        ticketNumber,
        lines: { create: lines.map((line) => ({ ...line, orderLineId: undefined })) },
        venueId,
        bookingId: input.bookingId || null,
        clientName: input.clientName,
        totalTtcCents,
        subtotalHtCents,
        vatAmountCents,
        paymentMethod: prismaPaymentMethod,
        cardAmountCents,
        cashAmountCents,
        depositDeductedCents,
      },
    });

    // Stock : on refuse de vendre plus que ce qui reste en rayon (les commandes sont déjà mises de côté)
    for (const line of lines) {
      if (!line.productId || line.orderLineId) continue;
      const product = await tx.product.findUniqueOrThrow({ where: { id: line.productId } });
      if (product.stock === null) continue;
      const moved = await moveStock(tx, {
        product,
        type: "SALE",
        delta: -line.quantity,
        quantity: line.quantity,
        saleTicketId: createdTicket.id,
      });
      if (!moved) throw new Error(`Stock insuffisant pour « ${line.label} ».`);
    }
    await collectOrders(tx, {
      venueId,
      saleTicketId: createdTicket.id,
      collected: lines.flatMap((l) => (l.orderLineId ? [{ orderLineId: l.orderLineId, quantity: l.quantity, paidCents: l.totalTtcCents }] : [])),
    });

    // B. Si lié à un RDV existant : passer son statut à COMPLETED
    if (input.bookingId) {
      // Un acompte jamais payé disparaît : le rendez-vous vient d'être réglé en entier au salon
      await tx.booking.updateMany({
        where: { id: input.bookingId, venueId, paymentStatus: { not: PaymentStatus.SUCCEEDED } },
        data: { depositCents: 0 },
      });
      const { count } = await tx.booking.updateMany({
        where: { id: input.bookingId, venueId },
        data: {
          status: BookingStatus.COMPLETED,
          paymentStatus: PaymentStatus.SUCCEEDED,
          remainingCents: 0,
        },
      });
      if (count === 0) throw new Error("Rendez-vous introuvable pour cet établissement.");
    }

    // C. Client identifié : CA cumulé, et une visite si au moins une prestation a été réalisée
    const booking = input.bookingId
      ? await tx.booking.findFirst({ where: { id: input.bookingId, venueId }, select: { customerId: true } })
      : null;
    const targetClientId = input.clientId || booking?.customerId || null;
    const isVisit = lines.some((l) => l.type === "SERVICE");
    if (targetClientId) {
      const existingClient = await tx.customerCRM.findFirst({
        where: { id: targetClientId, venueId },
      });
      if (existingClient) {
        await tx.customerCRM.update({
          where: { id: existingClient.id },
          data: {
            totalSpentCents: { increment: totalTtcCents + depositDeductedCents },
            ...(isVisit ? { totalVisits: { increment: 1 }, lastVisitAt: new Date() } : {}),
          },
        });
      }
    }

    return createdTicket;
  });

  const now = new Date();
  const dateStr = now.toISOString().split("T")[0];
  const timeStr = now.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return {
    id: ticket.ticketNumber,
    date: dateStr,
    time: timeStr,
    clientId: input.clientId || "anonymous",
    clientName: ticket.clientName,
    staffId: items[0]?.staffId || "",
    staffName: "Artisan Prestalinea",
    items: lines.map((l) => ({
      title: l.label,
      type: l.type === "PRODUCT" ? "product" : "service",
      price: l.unitPriceCents / 100,
      quantity: l.quantity,
    })),
    depositDeducted: ticket.depositDeductedCents / 100,
    subtotalHt: ticket.subtotalHtCents / 100,
    vatAmount: ticket.vatAmountCents / 100,
    totalTtc: ticket.totalTtcCents / 100,
    paymentMethod,
    cardAmount: ticket.cardAmountCents / 100,
    cashAmount: ticket.cashAmountCents / 100,
  };
}

/**
 * Récupère le résumé journalier des encaissements et l'état de clôture Z.
 */
export async function getDailySummary(venueId: string, dateStr?: string) {
  const targetDate = dateStr || formatUtcToLocalParts(new Date()).date;
  const rangeStart = createUtcDateFromLocal(targetDate, 0);
  const rangeEnd = createUtcDateFromLocal(targetDate, 23 * 60 + 59);

  // Recherche des tickets émis aujourd'hui
  const tickets = await db.saleTicket.findMany({
    where: {
      venueId,
      createdAt: {
        gte: rangeStart,
        lte: rangeEnd,
      },
    },
    orderBy: { createdAt: "desc" },
    include: { lines: true },
  });

  // Recherche d'une clôture journalière Z existante
  const closingDate = new Date(targetDate);
  closingDate.setHours(0, 0, 0, 0);

  const existingClosing = await db.dailyClosing.findFirst({
    where: {
      venueId,
      date: closingDate,
    },
  });

  // Calculs totaux
  const totalTtcCents = tickets.reduce((acc, t) => acc + t.totalTtcCents, 0);
  const totalHtCents = tickets.reduce((acc, t) => acc + t.subtotalHtCents, 0);
  const vatAmountCents = tickets.reduce((acc, t) => acc + t.vatAmountCents, 0);
  const totalDepositsCents = tickets.reduce((acc, t) => acc + t.depositDeductedCents, 0);
  const totalCardCents = tickets.reduce((acc, t) => acc + t.cardAmountCents, 0);
  const totalCashCents = tickets.reduce((acc, t) => acc + t.cashAmountCents, 0);
  const productSalesCents = tickets.reduce(
    (acc, t) => acc + t.lines.filter((l) => l.type === "PRODUCT").reduce((a, l) => a + l.totalTtcCents, 0),
    0
  );

  const mappedTickets: ProSaleTicket[] = tickets.map((t) => {
    const { date, time } = formatUtcToLocalParts(t.createdAt);
    return {
      id: t.ticketNumber,
      date,
      time,
      clientId: "client",
      clientName: t.clientName,
      staffId: "",
      staffName: "Artisan Prestalinea",
      items: t.lines.map((l) => ({
        title: l.label,
        type: l.type === "PRODUCT" ? ("product" as const) : ("service" as const),
        price: l.unitPriceCents / 100,
        quantity: l.quantity,
      })),
      depositDeducted: t.depositDeductedCents / 100,
      subtotalHt: t.subtotalHtCents / 100,
      vatAmount: t.vatAmountCents / 100,
      totalTtc: t.totalTtcCents / 100,
      paymentMethod: mapPaymentMethodToPro(t.paymentMethod),
      cardAmount: t.cardAmountCents / 100,
      cashAmount: t.cashAmountCents / 100,
    };
  });

  return {
    date: targetDate,
    isClosed: Boolean(existingClosing),
    closingDetails: existingClosing
      ? {
          id: existingClosing.id,
          totalTtc: existingClosing.totalTtcCents / 100,
          totalHt: existingClosing.totalHtCents / 100,
          totalVat: existingClosing.vatAmountCents / 100,
          totalCard: existingClosing.totalCardCents / 100,
          totalCash: existingClosing.totalCashCents / 100,
          cashCounted: existingClosing.cashCountedCents / 100,
          discrepancy: existingClosing.discrepancyCents / 100,
          closedAt: existingClosing.closedAt.toISOString(),
        }
      : null,
    totals: {
      totalTtc: totalTtcCents / 100,
      totalHt: totalHtCents / 100,
      vatAmount: vatAmountCents / 100,
      totalDeposits: totalDepositsCents / 100,
      totalCard: totalCardCents / 100,
      totalCash: totalCashCents / 100,
      ticketsCount: tickets.length,
      productSales: productSalesCents / 100,
    },
    tickets: mappedTickets,
  };
}

/**
 * Exécute la clôture journalière Z certifiée avec calcul de l'écart de caisse.
 */
export async function performDailyClosing(
  input: DailyClosingInput & { venueId: string }
) {
  const { venueId, cashCounted, startingFloat = 150 } = input;
  const targetDateStr = input.date || formatUtcToLocalParts(new Date()).date;

  const rangeStart = createUtcDateFromLocal(targetDateStr, 0);
  const rangeEnd = createUtcDateFromLocal(targetDateStr, 23 * 60 + 59);

  // Tous les tickets de la journée
  const tickets = await db.saleTicket.findMany({
    where: {
      venueId,
      createdAt: {
        gte: rangeStart,
        lte: rangeEnd,
      },
    },
  });

  const totalTtcCents = tickets.reduce((acc, t) => acc + t.totalTtcCents, 0);
  const totalHtCents = tickets.reduce((acc, t) => acc + t.subtotalHtCents, 0);
  const vatAmountCents = tickets.reduce((acc, t) => acc + t.vatAmountCents, 0);
  const totalDepositsCents = tickets.reduce((acc, t) => acc + t.depositDeductedCents, 0);
  const totalCardCents = tickets.reduce((acc, t) => acc + t.cardAmountCents, 0);
  const totalCashCents = tickets.reduce((acc, t) => acc + t.cashAmountCents, 0);

  const startingFloatCents = Math.round(startingFloat * 100);
  const cashCountedCents = Math.round(cashCounted * 100);
  const expectedCashInDrawerCents = startingFloatCents + totalCashCents;
  const discrepancyCents = cashCountedCents - expectedCashInDrawerCents;

  const closingDate = new Date(targetDateStr);
  closingDate.setHours(0, 0, 0, 0);

  const closing = await db.dailyClosing.upsert({
    where: {
      venueId_date: {
        venueId,
        date: closingDate,
      },
    },
    create: {
      venueId,
      date: closingDate,
      totalTtcCents,
      totalHtCents,
      vatAmountCents,
      totalCardCents,
      totalCashCents,
      totalDepositsCents,
      cashCountedCents,
      discrepancyCents,
      closedAt: new Date(),
    },
    update: {
      totalTtcCents,
      totalHtCents,
      vatAmountCents,
      totalCardCents,
      totalCashCents,
      totalDepositsCents,
      cashCountedCents,
      discrepancyCents,
      closedAt: new Date(),
    },
  });

  return {
    success: true,
    message: "Clôture Z journalière enregistrée avec succès.",
    closing: {
      id: closing.id,
      date: targetDateStr,
      totalTtc: closing.totalTtcCents / 100,
      totalHt: closing.totalHtCents / 100,
      vatAmount: closing.vatAmountCents / 100,
      totalCard: closing.totalCardCents / 100,
      totalCash: closing.totalCashCents / 100,
      totalDeposits: closing.totalDepositsCents / 100,
      cashCounted: closing.cashCountedCents / 100,
      expectedCash: expectedCashInDrawerCents / 100,
      discrepancy: closing.discrepancyCents / 100,
      ticketsCount: tickets.length,
      closedAt: closing.closedAt.toISOString(),
    },
  };
}
