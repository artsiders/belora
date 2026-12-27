"use client";

import { motion, useReducedMotion } from "framer-motion";

/** Ruban décoratif : tout son contenu se retrouve ailleurs dans la page. */
export function EditorialMarquee({ items }: { items: string[] }) {
  const isStill = useReducedMotion();
  return (
    <div
      className="group w-full overflow-hidden border-y border-neutral-800/80 bg-neutral-950 py-3.5 sm:py-4 select-none"
      aria-hidden="true"
    >
      <motion.div
        className="flex gap-12 sm:gap-16 whitespace-nowrap will-change-transform"
        animate={isStill ? undefined : { x: ["0%", "-50%"] }}
        transition={{
          repeat: Infinity,
          ease: "linear",
          duration: 36,
        }}
      >
        {/* Quadruple répétition pour garantir une continuité parfaite sur tous les écrans (y compris 4K) */}
        {[...items, ...items, ...items, ...items].map(
          (item, index) => (
            <div key={index} className="flex items-center gap-12 sm:gap-16 shrink-0">
              <span className="text-sm uppercase tracking-widest font-medium text-neutral-300/90 transition-colors group-hover:text-neutral-100">
                {item}
              </span>
              <span
                className="w-1.5 h-1.5 rotate-45 bg-primary-400/75 shrink-0"
                aria-hidden="true"
              />
            </div>
          )
        )}
      </motion.div>
    </div>
  );
}
