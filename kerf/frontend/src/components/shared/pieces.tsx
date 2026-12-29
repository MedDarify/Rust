"use client";

import { animate, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { cn } from "cn";

/** The picture of a machine, on a soft stage. The pictures are made by scripts/pictures.mjs. */
export function MachinePicture({ kind, className, sizes = "320px" }: { kind: string; className?: string; sizes?: string }) {
  return (
    <div aria-hidden className={cn("relative overflow-hidden rounded-xl bg-linear-to-b from-[#f7f8ef] to-[#dfe3cd] dark:from-[#34362b] dark:to-[#24251f]", className)}>
      <Image src={`/machines/${kind.toLowerCase()}.webp`} alt="" fill sizes={sizes} loading="eager" className="object-contain p-2" />
    </div>
  );
}

/** A number that counts up once, when it first appears, and slides to each new value. */
export function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const still = useReducedMotion();
  useEffect(() => {
    const show = (n: number) => {
      if (el.current) el.current.textContent = format(n);
    };
    if (still) {
      from.current = value;
      return show(value);
    }
    const run = animate(from.current, value, {
      duration: 0.8,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (n) => {
        from.current = n;
        show(n);
      },
    });
    return () => run.stop();
  }, [value, format, still]);
  // The real number is there from the start for readers that don't run the animation.
  return <span ref={el} className="figure">{format(value)}</span>;
}

/** The first cards of a page come up one after the other. */
export function Rise({ i = 0, className, children }: { i?: number; className?: string; children: React.ReactNode }) {
  return <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: i * 0.06, ease: [0.2, 0.8, 0.2, 1] }} className={className}>{children}</motion.div>;
}

/** A small ring that fills up. */
export function Ring({ value, color = "var(--lime-deep)", className, children }: { value: number; color?: string; className?: string; children?: React.ReactNode }) {
  const all = 2 * Math.PI * 15;
  return (
    <span aria-hidden className={cn("relative grid size-9 shrink-0 place-items-center", className)}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r="15" fill="none" stroke="var(--well)" strokeWidth="4.5" />
        {value > 0 && <circle cx="18" cy="18" r="15" fill="none" stroke={color} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${all * Math.min(1, value)} ${all}`} className="transition-[stroke-dasharray] duration-700" />}
      </svg>
      <span className="relative text-[0.625rem] font-semibold">{children}</span>
    </span>
  );
}
/** A thin bar for how far something is. */
export function Progress({ value, className, tone = "lime" }: { value: number; className?: string; tone?: "lime" | "warn" | "dark" }) {
  return <span aria-hidden className={cn("block h-1.5 overflow-hidden rounded-full bg-well", className)}><span className={cn("block h-full rounded-full transition-[width] duration-700", tone === "lime" ? "bg-lime-deep" : tone === "warn" ? "bg-warn" : "bg-ink")} style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} /></span>;
}
