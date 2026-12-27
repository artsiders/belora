import { Bell, PackageCheck, Boxes, ClipboardList, Megaphone, type LucideIcon } from "lucide-react";
import type { VenueShopKey, VenueShopSettings } from "@/modules/shop/settings";
import { formatDay, formatHours } from "@/modules/shop/format";

/**
 * Description des réglages d'une boutique, partagée par l'écran du salon et celui de la plateforme.
 * Un nouveau réglage s'ajoute ici et dans modules/shop/settings.ts, nulle part ailleurs.
 */
type Help = string | ((s: VenueShopSettings) => string);
type Base = { key: VenueShopKey; label: string; help?: Help; visible?: (s: VenueShopSettings) => boolean };
export type ShopField = Base &
  (
    | { kind: "toggle" }
    | { kind: "number"; unit: string; min: number; max: number }
    | { kind: "money"; min: number; max: number }
    | { kind: "choice"; options: { value: string; label: string }[] }
    | { kind: "text"; placeholder?: string; maxLength: number; multiline?: boolean; type?: "email" }
  );

export interface ShopSection {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  fields: ShopField[];
}

const HOUR = 3_600_000;

export const SHOP_SECTIONS: ShopSection[] = [
  {
    id: "pickup",
    title: "Retrait au salon",
    description: "Le client réserve en ligne, puis récupère et règle ses produits sur place.",
    icon: PackageCheck,
    fields: [
      { key: "pickupWithBooking", kind: "toggle", label: "Pendant un rendez-vous", help: "Les produits attendent le client et s'ajoutent à son ticket de caisse." },
      { key: "pickupStandalone", kind: "toggle", label: "En passant au salon", help: "Sans rendez-vous, pendant vos horaires d'ouverture." },
      {
        key: "prepHours", kind: "number", unit: "h", min: 0, max: 336, label: "Temps de préparation",
        visible: (s) => s.pickupStandalone,
        help: (s) => (Number.isFinite(s.prepHours) ? `Commande passée maintenant : retrait dès ${formatDay(new Date(Date.now() + s.prepHours * HOUR).toISOString())}.` : ""),
      },
      {
        key: "holdDays", kind: "number", unit: "jours", min: 1, max: 60, label: "Durée de garde",
        help: "Passé ce délai, la commande expire et les produits sont remis en vente.",
      },
      {
        key: "bookingDiscountPercent", kind: "number", unit: "%", min: 0, max: 50, label: "Remise pour un retrait en rendez-vous",
        visible: (s) => s.pickupWithBooking,
        help: "Appliquée au prix des produits. 0 pour ne pas en proposer.",
      },
      { key: "pickupInstructions", kind: "text", multiline: true, maxLength: 300, label: "Consignes de retrait", help: "Affichées au client et dans ses e-mails.", placeholder: "Ex : sonnez à l'accueil, votre sac est à votre nom." },
    ],
  },
  {
    id: "orders",
    title: "Commandes",
    description: "Ce que le client peut commander, et ce que vous validez.",
    icon: ClipboardList,
    fields: [
      {
        key: "autoAccept", kind: "toggle", label: "Acceptation automatique",
        help: (s) => (s.autoAccept ? "La commande est confirmée tout de suite." : "Vous acceptez chaque commande. Le stock est mis de côté en attendant."),
      },
      { key: "customerCanCancel", kind: "toggle", label: "Annulation par le client", help: (s) => (s.customerCanCancel ? "Possible en ligne jusqu'au retrait." : "Le client doit vous contacter pour annuler.") },
      { key: "requireAccount", kind: "toggle", label: "Compte obligatoire", help: (s) => (s.requireAccount ? "Le client doit se connecter pour commander." : "Un nom et un téléphone suffisent.") },
      { key: "allowNote", kind: "toggle", label: "Message du client", help: "Ajoute un champ libre à la commande." },
      {
        key: "onBookingCancelled", kind: "choice", label: "Si le rendez-vous est annulé",
        visible: (s) => s.pickupWithBooking,
        options: [{ value: "KEEP", label: "Garder la commande" }, { value: "CANCEL", label: "L'annuler aussi" }],
      },
      { key: "minOrderCents", kind: "money", min: 0, max: 100_000, label: "Minimum de commande", help: "0 pour ne pas en fixer." },
      { key: "maxUnitsPerProduct", kind: "number", unit: "unités", min: 1, max: 99, label: "Maximum par produit", help: "Modifiable sur chaque fiche produit." },
      { key: "maxUnitsPerOrder", kind: "number", unit: "unités", min: 1, max: 200, label: "Maximum par commande" },
      { key: "maxOpenOrdersPerCustomer", kind: "number", unit: "en cours", min: 1, max: 20, label: "Commandes en cours par client", help: "Évite que des produits soient bloqués sans être retirés." },
    ],
  },
  {
    id: "stock",
    title: "Stock",
    description: "S'applique aux produits dont vous suivez le stock.",
    icon: Boxes,
    fields: [
      {
        key: "stockDisplay", kind: "choice", label: "Quantité affichée au client",
        options: [{ value: "HIDDEN", label: "Jamais" }, { value: "LOW", label: "Stock faible" }, { value: "EXACT", label: "Toujours" }],
      },
      { key: "soldOutDisplay", kind: "choice", label: "Produits épuisés", options: [{ value: "SHOW", label: "Visibles" }, { value: "HIDE", label: "Masqués" }] },
      { key: "safetyStock", kind: "number", unit: "unités", min: 0, max: 100, label: "Réserve pour le salon", help: "Unités de chaque produit qui ne se vendent jamais en ligne." },
    ],
  },
  {
    id: "showcase",
    title: "Mise en avant",
    description: "Où vos produits apparaissent, en plus de la page boutique.",
    icon: Megaphone,
    fields: [
      { key: "showOnVenuePage", kind: "toggle", label: "Sur votre fiche publique" },
      { key: "venuePageCount", kind: "number", unit: "produits", min: 2, max: 12, label: "Produits sur la fiche", visible: (s) => s.showOnVenuePage },
      { key: "suggestInBooking", kind: "toggle", label: "Pendant la prise de rendez-vous", visible: (s) => s.pickupWithBooking, help: "Le client peut ajouter des produits avant de confirmer son rendez-vous." },
      { key: "suggestionCount", kind: "number", unit: "produits", min: 1, max: 6, label: "Produits proposés", visible: (s) => s.pickupWithBooking && s.suggestInBooking, help: "Vos produits mis en avant passent en premier." },
    ],
  },
  {
    id: "emails",
    title: "E-mails",
    description: "Les annulations et expirations sont toujours annoncées au client.",
    icon: Bell,
    fields: [
      { key: "notifyVenue", kind: "toggle", label: "Vous prévenir des commandes", help: "Nouvelle commande et annulation par le client." },
      { key: "notifyEmail", kind: "text", type: "email", maxLength: 160, label: "Adresse de réception", visible: (s) => s.notifyVenue, help: "Vide : l'e-mail de votre établissement.", placeholder: "boutique@monsalon.fr" },
      { key: "emailOnConfirm", kind: "toggle", label: "Confirmation au client" },
      { key: "emailOnReady", kind: "toggle", label: "Commande prête" },
      { key: "emailExpiryReminder", kind: "toggle", label: "Rappel avant expiration" },
      {
        key: "reminderHoursBefore", kind: "number", unit: "h", min: 2, max: 168, label: "Rappel envoyé avant", visible: (s) => s.emailExpiryReminder,
        help: (s) => (s.reminderHoursBefore >= 24 ? `Soit ${formatHours(s.reminderHoursBefore)} avant la fin de la garde.` : ""),
      },
    ],
  },
];
