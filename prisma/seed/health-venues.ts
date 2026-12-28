import type { HealthDetails } from "../../src/modules/health/health";
import type { DemoVenue } from "./demo-venues";

/** Cabinets fictifs : noms, téléphones et numéros RPPS inventés. */
export const HEALTH_ACTIVITIES = [
  { slug: "medecin", name: "Médecin", icon: "health", order: 20 },
  { slug: "osteopathe", name: "Ostéopathe", icon: "spine", order: 21 },
];

const noShop = { brand: "", shop: null, products: [], reviews: [] };

export const HEALTH_VENUES: (DemoVenue & { health: HealthDetails })[] = [
  {
    ...noShop, slug: "cabinet-morel-nantes", activity: "medecin", name: "Cabinet du Dr Claire Morel",
    tagline: "Médecine générale, adultes et enfants",
    description: "Cabinet de médecine générale près de la place Viarme. Le Dr Morel reçoit sur rendez-vous, adultes et enfants, pour les consultations courantes et le suivi régulier.",
    address: "14 Rue de Bel Air", postalCode: "44000", city: "Nantes", lat: 47.2213, lng: -1.5603, phone: "02 40 00 11 27",
    images: ["v-health-room", "v-health-gear", "v-health-scale"], days: [1, 2, 3, 4, 5], open: "08:30", close: "18:30",
    staff: [{ name: "Claire Morel", role: "Médecin généraliste" }],
    services: [{ category: "Consultations", items: [["Consultation de médecine générale", 20, 30, "Pour un adulte ou un enfant de plus de 6 ans."], ["Consultation d'un enfant de moins de 6 ans", 30, 35, "Apportez le carnet de santé."], ["Certificat médical", 20, 30, "Pour le sport ou une formation. Apportez le formulaire à remplir."]] }],
    health: { specialty: "Médecine générale", rpps: "00000000001", sector: "SECTOR_1", vitaleCard: true, languages: "Français, anglais", access: "Rez-de-chaussée, accès de plain-pied. Tram 3, arrêt Viarme." },
  },
  {
    ...noShop, slug: "cabinet-dermatologie-lyon", activity: "medecin", name: "Cabinet de dermatologie du Dr Karim Haddad",
    tagline: "Dermatologie, adultes et adolescents",
    description: "Cabinet de dermatologie du 6e arrondissement. Le Dr Haddad reçoit les adultes et les adolescents, pour une première visite comme pour un suivi.",
    address: "52 Cours Vitton", postalCode: "69006", city: "Lyon", lat: 45.7698, lng: 4.8524, phone: "04 78 00 36 19",
    images: ["v-derm-desk", "v-derm-scrubs", "v-derm-flatlay"], days: [1, 2, 4, 5], open: "09:00", close: "18:00",
    staff: [{ name: "Karim Haddad", role: "Dermatologue" }],
    services: [{ category: "Consultations", items: [["Consultation de dermatologie", 20, 60, "Apportez le courrier de votre médecin traitant si vous en avez un."], ["Contrôle des grains de beauté", 30, 70, "Examen de la peau, de la tête aux pieds."]] }],
    health: { specialty: "Dermatologie", rpps: "00000000002", sector: "SECTOR_2_OPTAM", vitaleCard: true, languages: "Français, arabe", access: "2e étage avec ascenseur. Métro A, arrêt Masséna." },
  },
  {
    ...noShop, slug: "cabinet-osteopathie-rennes", activity: "osteopathe", name: "Cabinet d'ostéopathie Léa Fontaine",
    tagline: "Ostéopathie, adultes, sportifs et nourrissons",
    description: "Cabinet d'ostéopathie du centre de Rennes. Léa Fontaine reçoit les adultes, les sportifs et les nourrissons, et prévoit une heure pour une première séance.",
    address: "9 Rue Saint-Hélier", postalCode: "35000", city: "Rennes", lat: 48.1069, lng: -1.6712, phone: "02 99 00 45 08",
    images: ["v-osteo-table", "v-osteo-stretch", "v-health-room"], days: [1, 2, 3, 4, 5, 6], open: "09:00", close: "19:00",
    staff: [{ name: "Léa Fontaine", role: "Ostéopathe D.O." }],
    services: [{ category: "Séances", items: [["Première séance adulte", 60, 65, "Un temps d'échange, puis la séance."], ["Séance de suivi", 45, 60, "Pour les patients déjà reçus au cabinet."], ["Séance nourrisson", 45, 55, "Jusqu'à 2 ans, en présence d'un parent."]] }],
    health: { specialty: "Ostéopathie", rpps: "00000000003", sector: "NOT_COVERED", vitaleCard: false, languages: "Français", access: "1er étage sans ascenseur. Métro A, arrêt Gares." },
  },
];
