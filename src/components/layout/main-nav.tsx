import { Suspense } from "react";
import { connection } from "next/server";
import { getCachedNavigation } from "@/modules/home/home.cache";
import type { NavigationData } from "@/modules/home/home.service";
import { MainNavClient } from "./main-nav-client";

/** En-tête public. Il s'affiche tout de suite ; les métiers arrivent dès qu'ils sont lus. */
export function MainNav() {
  return (
    <Suspense fallback={<MainNavClient navigation={null} />}>
      <LoadedNav />
    </Suspense>
  );
}

async function LoadedNav() {
  await connection();
  let navigation: NavigationData;
  try {
    navigation = await getCachedNavigation();
  } catch (err) {
    // Le menu ne doit jamais empêcher une page de s'afficher
    console.error("Navigation indisponible :", err);
    navigation = { activities: [], hasProducts: true };
  }
  return <MainNavClient navigation={navigation} />;
}
