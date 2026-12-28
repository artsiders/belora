import { db } from "@/lib/db";
import { getHomeSettings } from "@/modules/home/home.service";
import { publicVenueWhere } from "@/modules/shop/marketplace.service";

const COLUMNS = 3;
const PER_COLUMN = 2;
/** Premier rendez-vous du matin, puis de l'après-midi ; chaque colonne est décalée d'une demi-heure. */
const STARTS = [10 * 60, 14 * 60];

export interface ProDemoAppointment {
  id: string;
  service: string;
  category: string;
  start: string;
  end: string;
  durationMinutes: number;
  priceCents: number;
}

export interface ProDemo {
  venue: { slug: string; name: string; city: string };
  staff: { id: string; name: string; role: string; avatar: string | null; appointments: ProDemoAppointment[] }[];
  totalCents: number;
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}h${String(minutes % 60).padStart(2, "0")}`;

/** Un cabinet de santé ne sert jamais de vitrine. */
const demoWhere = async () => ({ AND: [await publicVenueWhere(), { NOT: { activity: { is: { isHealth: true } } } }, { staff: { some: { isActive: true } } }, { services: { some: { isActive: true } } }] });

/** Salons que l'administration peut montrer sur la page pro. */
export async function listProDemoVenues() {
  return db.venue.findMany({ where: await demoWhere(), orderBy: { name: "asc" }, select: { slug: true, name: true, city: true } });
}

/**
 * Journée d'exemple : l'équipe, les prestations et les prix publics d'un salon.
 * Aucun vrai rendez-vous, client ou chiffre d'affaires n'est lu.
 */
export async function getProDemo(): Promise<ProDemo | null> {
  const { proDemo } = await getHomeSettings();
  if (proDemo === "none") return null;
  const venue = await db.venue.findFirst({
    where: { AND: [await demoWhere(), ...(proDemo === "auto" ? [] : [{ slug: proDemo }])] },
    orderBy: [{ staff: { _count: "desc" } }, { createdAt: "asc" }],
    select: {
      slug: true, name: true, city: true,
      staff: { where: { isActive: true }, orderBy: { createdAt: "asc" }, take: COLUMNS, select: { id: true, name: true, role: true, avatarUrl: true } },
      services: { where: { isActive: true }, orderBy: [{ category: { order: "asc" } }, { order: "asc" }], select: { id: true, name: true, durationMinutes: true, priceCents: true, category: { select: { name: true } } } },
    },
  });
  if (!venue) return null;

  const staff = venue.staff.map((member, column) => {
    let free = 0;
    const appointments = venue.services
      .filter((_, i) => i % venue.staff.length === column)
      .slice(0, PER_COLUMN)
      .map((s, row) => {
        const start = Math.max(STARTS[row] + column * 30, free);
        free = start + s.durationMinutes;
        return { id: s.id, service: s.name, category: s.category.name, start: clock(start), end: clock(free), durationMinutes: s.durationMinutes, priceCents: s.priceCents };
      });
    return { id: member.id, name: member.name, role: member.role, avatar: member.avatarUrl, appointments };
  });
  return {
    venue: { slug: venue.slug, name: venue.name, city: venue.city },
    staff,
    totalCents: staff.flatMap((m) => m.appointments).reduce((sum, a) => sum + a.priceCents, 0),
  };
}

export async function getProNetwork(): Promise<{ venues: number; cities: number }> {
  const venues = await db.venue.findMany({ where: await publicVenueWhere(), select: { city: true } });
  return { venues: venues.length, cities: new Set(venues.map((v) => v.city)).size };
}
