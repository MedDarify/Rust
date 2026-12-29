"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useState } from "react";
import { PersonMark } from "@/components/shared/bits";

const SPRING = { stiffness: 100, damping: 15 };

/** From Aceternity UI (Animated Tooltip): faces in a row that say who they are. Works with the keyboard and a tap too. */
export function AnimatedTooltip({ people }: { people: { id: string; name: string; title: string }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const still = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useSpring(useTransform(x, [-20, 20], [-14, 14]), SPRING);
  const move = useSpring(useTransform(x, [-20, 20], [-12, 12]), SPRING);
  return (
    <ul className="flex">
      {people.map((p, i) => (
        <li key={p.id} className="relative -mr-2.5" onMouseEnter={() => setOpen(p.id)} onMouseLeave={() => setOpen(null)}>
          <AnimatePresence>
            {open === p.id && (
              <motion.span
                initial={{ opacity: 0, y: 10, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 260, damping: 18 }}
                style={still ? undefined : { x: move, rotate }}
                className={`pointer-events-none absolute bottom-full z-50 mb-2 rounded-lg bg-bar px-3 py-1.5 text-xs whitespace-nowrap text-white shadow-lg ${i === 0 ? "left-0" : "left-1/2 -ml-14"}`}
              >
                <span className="block font-semibold">{p.name}</span>
                <span className="text-bar-ink">{p.title}</span>
              </motion.span>
            )}
          </AnimatePresence>
          <button
            type="button"
            aria-label={`${p.name}, ${p.title}`}
            onFocus={() => setOpen(p.id)}
            onBlur={() => setOpen(null)}
            onMouseMove={(e) => x.set(e.nativeEvent.offsetX - e.currentTarget.offsetWidth / 2)}
            className="ring-focus relative block rounded-full border-2 border-sheet transition-transform hover:z-10 hover:scale-105 focus-visible:z-10"
          >
            <PersonMark name={p.name} className="size-10" />
          </button>
        </li>
      ))}
    </ul>
  );
}
