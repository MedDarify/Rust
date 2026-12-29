"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

/*
 * The tick gauge of "Radial Progress" from doodle-ui, found on 21st.dev, cut down to a filled
 * and an empty part. https://github.com/KanchanaSW/doodle-ui
 * Copyright (c) 2026 KanchanaSW (doodle-ui). MIT License.
 */
const TICKS = 61;
const START = 240;
const SWEEP = 240;
const INNER = 70;
const OUTER = 94;
const round = (n: number) => Math.round(n * 100) / 100;

export function BedGauge({ value, label, children }: { value: number; label: string; children: React.ReactNode }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const run = animate(0, value, { duration: still ? 0 : 0.9, ease: [0.2, 0.7, 0.2, 1], onUpdate: setShown });
    return () => run.stop();
  }, [value, still]);
  const filled = Math.round((shown / 100) * TICKS);
  return (
    <div className="relative mx-auto w-full max-w-72" role="img" aria-label={label}>
      <svg viewBox="0 0 200 152" className="block w-full" aria-hidden>
        <defs><linearGradient id="beds" x1="0" x2="1"><stop offset="0" stopColor="var(--glow-b)" /><stop offset="1" stopColor="var(--glow-a)" /></linearGradient></defs>
        {Array.from({ length: TICKS }, (_, i) => {
          const u = i / (TICKS - 1);
          const angle = ((START + u * SWEEP - 90) * Math.PI) / 180;
          const on = i < filled;
          // The last filled tick stands out a little, like the needle of an instrument.
          const out = on && i === filled - 1 ? OUTER + 5 : on ? OUTER : OUTER - 8;
          const inner = on ? INNER : INNER + 8;
          return <line key={i} x1={round(100 + Math.cos(angle) * inner)} y1={round(101 + Math.sin(angle) * inner)} x2={round(100 + Math.cos(angle) * out)} y2={round(101 + Math.sin(angle) * out)} stroke={on ? `color-mix(in oklab, var(--glow-b), var(--glow-a) ${Math.round(u * 100)}%)` : "var(--quiet)"} strokeWidth={on ? 3.6 : 2} strokeLinecap="round" />;
        })}
      </svg>
      <div className="absolute inset-x-0 top-[37%] text-center">{children}</div>
    </div>
  );
}
