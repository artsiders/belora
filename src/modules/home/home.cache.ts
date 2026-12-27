import { cacheLife, cacheTag } from "next/cache";
import { getCategoryPage } from "@/modules/venues/category-page.service";
import { getProDemo, getProNetwork } from "@/modules/pro/pro-landing.service";
import { getHomeData, getNavigation } from "./home.service";

export const HOME_TAG = "home";
/** Une minute : assez court pour les créneaux, assez long pour épargner la base. */
const LIFE = { stale: 60, revalidate: 60, expire: 300 };

export async function getCachedHomeData() {
  "use cache";
  cacheLife(LIFE);
  cacheTag(HOME_TAG);
  return getHomeData();
}

export async function getCachedNavigation() {
  "use cache";
  cacheLife(LIFE);
  cacheTag(HOME_TAG);
  return getNavigation();
}

export async function getCachedCategoryPage(slug: string) {
  "use cache";
  cacheLife(LIFE);
  cacheTag(HOME_TAG);
  return getCategoryPage(slug);
}

export async function getCachedProDemo() {
  "use cache";
  cacheLife(LIFE);
  cacheTag(HOME_TAG);
  return getProDemo();
}

export async function getCachedProNetwork() {
  "use cache";
  cacheLife(LIFE);
  cacheTag(HOME_TAG);
  return getProNetwork();
}

/** Faut-il montrer « Produits » ? En cas de doute, oui : la page dit elle-même quand elle est vide. */
export async function sellsProducts(): Promise<boolean> {
  try {
    return (await getCachedNavigation()).hasProducts;
  } catch (err) {
    console.error("Présence de produits inconnue :", err);
    return true;
  }
}
