"use client";

import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";

type Dot = { x: number; y: number; r: number };
const W = 800;
const H = 80;

/** From Aceternity UI (Placeholders And Vanish Input): shows what can be asked, and the question turns to dust when it is sent. */
export function VanishInput({ placeholders, label, onSend, disabled }: { placeholders: string[]; label: string; onSend: (text: string) => void; disabled?: boolean }) {
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && setShown((n) => (n + 1) % placeholders.length), 3500);
    return () => clearInterval(t);
  }, [placeholders.length]);

  function vanish() {
    const c = canvas.current;
    const ctx = c?.getContext("2d", { willReadFrequently: true });
    if (!c || !ctx || !input.current || still) return setValue("");
    const css = getComputedStyle(input.current);
    c.width = W;
    c.height = H;
    ctx.font = `${parseFloat(css.fontSize) * 2}px ${css.fontFamily}`;
    ctx.fillStyle = css.color;
    ctx.textBaseline = "middle";
    ctx.fillText(value, 0, H / 2);
    const { data } = ctx.getImageData(0, 0, W, H);
    let dots: Dot[] = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 100) dots.push({ x, y, r: 2 });
    let edge = dots.reduce((m, d) => Math.max(m, d.x), 0);
    setBusy(true);
    setValue("");
    const step = () => {
      edge -= 24;
      dots = dots.filter((d) => {
        if (d.x < edge) return true;
        d.x += Math.random() > 0.5 ? 1.5 : -1.5;
        d.y += Math.random() > 0.5 ? 1.5 : -1.5;
        d.r -= 0.14 * Math.random();
        return d.r > 0;
      });
      ctx.clearRect(0, 0, W, H);
      for (const d of dots) ctx.fillRect(d.x, d.y, d.r, d.r);
      if (dots.length) requestAnimationFrame(step);
      else setBusy(false);
    };
    step();
  }

  return (
    <form
      className="relative h-12 w-full overflow-hidden rounded-full bg-well focus-within:ring-3 focus-within:ring-ring/45"
      onSubmit={(e) => {
        e.preventDefault();
        const text = value.trim();
        if (!text || disabled) return;
        onSend(text);
        vanish();
      }}
    >
      <canvas ref={canvas} aria-hidden className={cn("pointer-events-none absolute top-1/2 left-5 h-10 w-[400px] -translate-y-1/2", !busy && "opacity-0")} />
      <input ref={input} aria-label={label} value={value} maxLength={300} onChange={(e) => setValue(e.target.value)} className="h-full w-full rounded-full bg-transparent pr-14 pl-5 text-sm outline-none" />
      {!value && !busy && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center pr-14 pl-5 text-sm text-soft">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={shown} initial={{ y: 5, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={{ duration: 0.25 }} className="truncate">{placeholders[shown]}</motion.span>
          </AnimatePresence>
        </div>
      )}
      <button type="submit" aria-label="Ask" disabled={!value.trim() || disabled} className="ring-focus absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full bg-primary text-primary-foreground transition-colors disabled:bg-quiet disabled:text-sheet"><ArrowUp className="size-4" aria-hidden /></button>
    </form>
  );
}
