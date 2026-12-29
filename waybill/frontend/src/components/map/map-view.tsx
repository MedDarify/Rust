"use client";

import { LocateFixed, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import type { Point } from "@/lib/types";
import type { MapLine, MapMark, RoadMap } from "./map";

export type { MapLine, MapMark };
const PAD = { top: 56, right: 56, bottom: 40, left: 40 };

/**
 * The map with our lines and marks. `frame` names what it looks at: when that changes, the map
 * moves there. Everything it shows is also in a list or table beside it.
 */
export function MapView({ label, lines, marks, look, frame, picked = "", onPick, pad = PAD, tall, className, children }: { label: string; lines: MapLine[]; marks: MapMark[]; look: Point[]; frame: string; picked?: string; onPick?: (id: string) => void; pad?: typeof PAD; tall?: boolean; className?: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const map = useRef<RoadMap | null>(null);
  const now = useRef({ lines, marks, look, frame, picked, onPick, pad });
  const { resolvedTheme } = useTheme();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [full, setFull] = useState(false);

  useEffect(() => {
    now.current = { lines, marks, look, frame, picked, onPick, pad };
    map.current?.set(lines, marks);
    map.current?.pick(picked);
    map.current?.fit(look, frame, pad);
  }, [lines, marks, look, frame, picked, onPick, pad]);

  useEffect(() => {
    let gone = false;
    import("./map").then(({ RoadMap: Maker }) => Maker.open(box.current!, resolvedTheme === "dark", (id) => now.current.onPick?.(id))).then((m) => {
      if (gone) return m.close();
      map.current = m;
      const n = now.current;
      m.set(n.lines, n.marks);
      m.pick(n.picked);
      m.fit(n.look, n.frame, n.pad);
      setState("ready");
    }).catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      map.current?.close();
      map.current = null;
    };
  }, [resolvedTheme]);

  useEffect(() => {
    const change = () => {
      setFull(document.fullscreenElement === shell.current);
      map.current?.resize();
    };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  const tool = "ring-focus grid size-9 place-items-center bg-sheet text-ink hover:bg-muted";
  return (
    <section ref={shell} aria-label={label} className={cn("relative isolate overflow-hidden rounded-2xl bg-panel", tall ? "h-[min(38rem,72dvh)]" : "h-80", className, full && "h-dvh! rounded-none")}>
      <div ref={box} className="absolute! inset-0" />
      {state === "failed" && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-soft">This browser cannot draw the map. The list has the same information.</p>}
      <div className="absolute top-3 right-3 grid gap-2">
        <div className="grid divide-y overflow-hidden rounded-xl shadow-sm max-sm:hidden">
          <button type="button" className={tool} aria-label="Closer" onClick={() => map.current?.zoom(1)}><Plus className="size-4" /></button>
          <button type="button" className={tool} aria-label="Further away" onClick={() => map.current?.zoom(-1)}><Minus className="size-4" /></button>
        </div>
        <button type="button" className={cn(tool, "rounded-xl shadow-sm")} aria-label="Show everything" onClick={() => map.current?.fit(look, frame, pad, true)}><LocateFixed className="size-4" /></button>
        <button type="button" className={cn(tool, "rounded-xl shadow-sm max-sm:hidden")} aria-label={full ? "Leave full screen" : "Full screen"} onClick={() => (full ? document.exitFullscreen() : shell.current?.requestFullscreen())}>{full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</button>
      </div>
      {children}
    </section>
  );
}

const SAMPLE: Record<MapLine["kind"], string> = { road: "bg-ink/55 h-px", done: "bg-ink h-[3px]", ahead: "bg-ink/40 h-[3px]", jam: "bg-bad h-[3px]", better: "bg-[var(--c1)] h-[3px]", before: "h-0 border-t-2 border-dashed border-[#a5a59c]" };
/** What the lines mean. */
export function MapKey({ items, className }: { items: [MapLine["kind"], string][]; className?: string }) {
  return <ul className={cn("absolute bottom-3 left-3 flex max-w-[calc(100%-4.5rem)] flex-wrap gap-x-3.5 gap-y-1 rounded-full bg-sheet px-3.5 py-2 text-xs shadow-sm max-sm:rounded-xl", className)}>{items.map(([kind, name]) => <li key={kind} className="flex items-center gap-1.5"><span aria-hidden className={cn("w-4 rounded-full", SAMPLE[kind])} />{name}</li>)}</ul>;
}
