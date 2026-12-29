"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

/** From Aceternity UI (Container Scroll Animation): a screen that stands up while you scroll. */
export function ContainerScroll({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 85%", "start 15%"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], still ? [0, 0] : [22, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], still ? [1, 1] : [0.94, 1]);
  return (
    <div ref={box} style={{ perspective: "1200px" }}>
      <motion.div style={{ rotateX, scale, transformOrigin: "50% 0%" }} className="mx-auto w-full max-w-6xl rounded-[1.75rem] border border-white/25 bg-white/15 p-1.5 shadow-[0_60px_100px_-40px_rgb(0_0_0/0.55)] backdrop-blur-sm sm:rounded-[2.25rem] sm:p-3">
        <div className="overflow-hidden rounded-[1.4rem] sm:rounded-[1.6rem]">{children}</div>
      </motion.div>
    </div>
  );
}
