"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

/** From Aceternity UI (Timeline): dates stay at the top while their entries pass, and a green line follows the reading. */
export function Timeline({ data }: { data: { key: string; title: string; content: React.ReactNode }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 60%", "end 60%"] });
  const scaleY = useTransform(scrollYProgress, [0, 1], still ? [1, 1] : [0, 1]);
  return (
    <div ref={box} className="relative">
      <span aria-hidden className="absolute top-2 bottom-2 left-[7px] w-0.5 overflow-hidden rounded-full bg-line">
        <motion.span style={{ scaleY }} className="block h-full origin-top rounded-full bg-[linear-gradient(var(--glow-a),var(--glow-b))]" />
      </span>
      <ol>
        {data.map((d) => (
          <li key={d.key} className="relative grid gap-x-6 pb-7 pl-8 last:pb-0 md:grid-cols-[7.5rem_minmax(0,1fr)]">
            <span aria-hidden className="absolute top-1.5 left-0 size-4 rounded-full border-4 border-sheet bg-brand" />
            <h3 className="self-start bg-sheet py-0.5 text-sm font-medium text-soft md:sticky md:top-6">{d.title}</h3>
            <div className="min-w-0 max-md:mt-1.5">{d.content}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}
