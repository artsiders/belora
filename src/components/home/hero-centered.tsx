"use client";

import { useState } from "react";
import Image from "next/image";
import { SearchBar } from "@/components/search/search-bar";
import { Segmented } from "@/components/ui/segmented";

interface HeroCenteredProps {
  title?: string;
  activities?: { slug: string; name: string }[];
  cities?: string[];
  withProducts?: boolean;
}

type Mode = "booking" | "product";

/** La hauteur laisse toujours voir le menu et le filtre des métiers sans défiler. */
export function HeroCentered({ title, activities = [], cities = [], withProducts = false }: HeroCenteredProps) {
  const [mode, setMode] = useState<Mode>("booking");

  return (
    <section className="relative w-full h-[calc(100dvh-12.84375rem)] sm:h-[calc(100dvh-13.59375rem)] min-h-115 bg-neutral-100 flex flex-col justify-end">
      <div className="absolute inset-0 z-0">
        <Image src="/images/heroes/people-collage-design.webp" alt="" fill priority sizes="100vw" className="object-cover object-center" />
        <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-black/10 pointer-events-none" />
      </div>
      {title && <h1 className="sr-only">{title}</h1>}

      <div className="relative z-20 w-full max-w-4xl mx-auto px-3 sm:px-6 pb-6 sm:pb-8 md:pb-10 space-y-3">
        {withProducts && (
          <Segmented<Mode>
            label="Que cherchez-vous ?"
            value={mode}
            onChange={setMode}
            options={[
              { value: "booking", label: "Un rendez-vous" },
              { value: "product", label: "Un produit" },
            ]}
          />
        )}
        <SearchBar mode={mode === "product" ? "product" : "venue"} surface="photo" calendarSide="top" activities={activities} cities={cities} />
      </div>
    </section>
  );
}
