"use client";

import { Pause, Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef } from "react";
import { cn } from "cn";
import type { Mark } from "@/gen/views";
import { type Player, peaksOf, type Spoken } from "@/lib/player";
import { lengthLong, lengthText } from "@/lib/time";

const BARS = 120;
/**
 * After "Waveform player" by xevrion on 21st.dev (MIT, https://21st.dev/@xevrion/components/xevrion-waveform-player).
 * The wave is drawn twice, a quiet copy and an inked one that is cut at the playhead. So playing changes one clip and not a hundred bars.
 */
export function Waveform({ player: p, lines, marks = [], color = "var(--phone)", className }: { player: Player; lines: Spoken[]; marks?: Mark[]; color?: string; className?: string }) {
  const peaks = useMemo(() => peaksOf(lines, BARS), [lines]);
  const wave = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const part = p.all ? p.at / p.all : 0;
  const to = (x: number) => {
    const box = wave.current?.getBoundingClientRect();
    if (box) p.seek(((x - box.left) / box.width) * p.all);
  };
  const near = marks.findLast((m) => m.second <= p.at + 0.5);
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <button type="button" onClick={p.toggle} aria-label={p.playing ? "Pause" : "Read the call aloud"} className="ring-focus grid size-11 shrink-0 place-items-center rounded-full bg-pine text-white transition-transform active:scale-95">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={String(p.playing)} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.4 }} transition={{ duration: 0.16 }}>{p.playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}</motion.span>
        </AnimatePresence>
      </button>
      <div className="min-w-0 flex-1">
        <div
          ref={wave}
          role="slider"
          tabIndex={0}
          aria-label="Place in the call"
          aria-valuemin={0}
          aria-valuemax={Math.floor(p.all)}
          aria-valuenow={Math.floor(p.at)}
          aria-valuetext={`${lengthLong(Math.floor(p.at))} of ${lengthLong(Math.floor(p.all))}${near ? `, ${near.label}` : ""}`}
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (drag.current = true), to(e.clientX))}
          onPointerMove={(e) => drag.current && to(e.clientX)}
          onPointerUp={() => (drag.current = false)}
          onKeyDown={(e) => {
            const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
            if (step) p.seek(p.at + step);
            else if (e.key === "Home") p.seek(0);
            else if (e.key === " ") p.toggle();
            else return;
            e.preventDefault();
          }}
          className="ring-focus relative h-12 cursor-pointer touch-none rounded-md select-none"
        >
          <Bars peaks={peaks} color="var(--quiet)" />
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${(1 - part) * 100}% 0 0)` }}><Bars peaks={peaks} color={color} /></div>
          {marks.map((m) => <span key={m.label + m.second} aria-hidden className="absolute -bottom-1 size-1.5 -translate-x-1/2 rounded-full bg-warn" style={{ left: `${(m.second / (p.all || 1)) * 100}%` }} />)}
        </div>
      </div>
      <p className="figure shrink-0 text-right text-sm"><span className="font-medium">{lengthText(p.at)}</span><span className="text-soft max-sm:block"> of {lengthText(p.all)}</span></p>
      <button type="button" onClick={p.faster} aria-label={`Speed ${p.rate}`} className="ring-focus figure hidden h-8 w-12 shrink-0 rounded-lg bg-well text-[0.8125rem] font-medium sm:block">{p.rate}×</button>
    </div>
  );
}
const Bars = ({ peaks, color }: { peaks: number[]; color: string }) => <div aria-hidden className="absolute inset-0 flex items-center gap-[0.35%]">{peaks.map((p, i) => <span key={i} className={cn("min-w-px flex-1 rounded-full", i % 2 && "max-sm:hidden")} style={{ height: `${Math.min(100, p * 100)}%`, background: color }} />)}</div>;
