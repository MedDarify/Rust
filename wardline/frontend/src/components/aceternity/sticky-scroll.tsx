"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { useRef, useState } from "react";
import { cn } from "cn";

/** From Aceternity UI (Sticky Scroll Reveal): text scrolls on the left, its picture stays on the right. Follows the page, not a box inside it. */
export function StickyScroll({ content }: { content: { title: string; text: string; picture: React.ReactNode }[] }) {
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 45%", "end 55%"] });
  useMotionValueEvent(scrollYProgress, "change", (at) => setActive(Math.min(content.length - 1, Math.max(0, Math.floor(at * content.length)))));
  return (
    <div ref={box} className="grid gap-x-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <ol>
        {content.map((c, i) => (
          <li key={c.title} className={cn("py-6 transition-opacity duration-300 lg:flex lg:min-h-[62vh] lg:flex-col lg:justify-center", active !== i && "lg:opacity-35")}>
            <h3 className="wide text-2xl font-semibold sm:text-3xl">{c.title}</h3>
            <p className="mt-3 max-w-[46ch] leading-relaxed text-soft">{c.text}</p>
            <div className="mt-5 lg:hidden">{c.picture}</div>
          </li>
        ))}
      </ol>
      <div className="hidden lg:block">
        <div className="sticky top-0 grid h-dvh items-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={active} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.22 }}>{content[active].picture}</motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
