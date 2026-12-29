"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { MACHINES } from "@/lib/names";
import type { WorkCenter } from "@/lib/types";
import type { Hall } from "./hall";

/** The hall with a button above every machine. Without WebGL it says so, and the list next to it does the same job. */
export function ShopFloor({ centers, picked, onPick, className }: { centers: WorkCenter[]; picked: string; onPick: (id: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const hall = useRef<Hall | null>(null);
  const latest = useRef({ centers, picked, onPick });
  const { resolvedTheme } = useTheme();
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  useEffect(() => {
    latest.current = { centers, picked, onPick };
    hall.current?.show(centers);
    hall.current?.select(picked);
  }, [centers, picked, onPick]);
  useEffect(() => {
    hall.current?.colors(resolvedTheme === "dark");
  }, [resolvedTheme, state]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    void import("./hall").then(({ Hall }) => {
      if (gone) return;
      try {
        const h = new Hall(el, (id) => el.querySelector<HTMLElement>(`[data-machine="${id}"]`), (id) => latest.current.onPick(id));
        h.show(latest.current.centers);
        h.select(latest.current.picked);
        hall.current = h;
        setState("ready");
      } catch {
        setState("none");
      }
    });
    return () => {
      gone = true;
      hall.current?.close();
      hall.current = null;
    };
  }, []);
  return (
    <div ref={box} className={cn("relative isolate overflow-hidden bg-well", className)}>
      {state === "none" && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-soft">This browser can’t show 3D. The list has the same machines.</p>}
      {state === "loading" && <p className="absolute inset-0 grid place-items-center text-sm text-soft">Opening the hall</p>}
      {state === "ready" && centers.map((c) => (
        <button
          key={c.id}
          type="button"
          data-machine={c.id}
          aria-pressed={picked === c.id}
          onClick={() => onPick(picked === c.id ? "" : c.id)}
          className={cn("ring-focus absolute top-0 left-0 z-1 flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap opacity-0 shadow-sm will-change-transform", picked === c.id ? "z-2 bg-bar text-white" : "bg-sheet/95 text-ink hover:bg-sheet")}
        >
          <span aria-hidden className={cn("size-2 rounded-full", c.state === "DOWN" && "animate-blink")} style={{ background: MACHINES[c.state]?.color }} />
          <span className="max-md:hidden">{c.name}</span><span className="md:hidden">{c.code}</span><span className="sr-only">{MACHINES[c.state]?.name}</span>
        </button>
      ))}
    </div>
  );
}
