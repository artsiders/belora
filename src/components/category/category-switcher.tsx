import { ActivityCircles } from "@/components/activities/activity-circles";
import type { CategoryPageData } from "@/modules/venues/category-page.service";

/** Passage d'une page métier à l'autre, ou aux produits (`currentSlug` : « products »). */
export function CategorySwitcher({ activities, currentSlug, withProducts }: { activities: CategoryPageData["activities"]; currentSlug: string; withProducts: boolean }) {
  return (
    <section className="w-full bg-white border-b border-neutral-200/80 py-4 sm:py-5">
      <div className="container-belora">
        <ActivityCircles activeSlug={currentSlug} withProducts={withProducts} items={[{ slug: "all", name: "Tout", href: "/search", icon: "all" }, ...activities.map((a) => ({ ...a, href: `/category/${a.slug}` }))]} />
      </div>
    </section>
  );
}
