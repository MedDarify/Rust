"use client";

import { RotateCcw, RotateCw } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import type { Pallet } from "@/lib/types";
import type { TruckStage } from "./truck";

/** A truck you can turn. The facts about it stand as text beside it, so without 3D nothing is lost. */
export function TruckView({ label, color = "#efe9dc", cold = false, moving = false, pallets, picked, view = "side", className, children }: { label: string; color?: string; cold?: boolean; moving?: boolean; pallets?: Pallet[]; picked?: number; view?: "side" | "load"; className?: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<TruckStage | null>(null);
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const now = useRef({ color, cold, moving, pallets, picked, dark });

  useEffect(() => {
    now.current = { color, cold, moving, pallets, picked, dark };
    stage.current?.set(now.current);
  }, [color, cold, moving, pallets, picked, dark]);

  useEffect(() => {
    let gone = false;
    import("./truck").then(({ TruckStage: Maker }) => {
      if (gone || !box.current) return;
      stage.current = new Maker(box.current, now.current, view);
      setState("ready");
    }).catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      stage.current?.close();
      stage.current = null;
    };
  }, [dark, view]);

  const turn = "ring-focus grid size-8 place-items-center rounded-full bg-sheet/85 text-soft hover:text-ink";
  return (
    <div className={cn("relative", className)}>
      <div ref={box} role="img" aria-label={label} className={cn("absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing motion-safe:transition-opacity motion-safe:duration-700", state === "ready" ? "opacity-100" : "opacity-0")} />
      {state === "ready" && (
        <div data-no-print className="absolute right-2 bottom-2 z-1 flex gap-1">
          <button type="button" className={turn} aria-label="Turn the truck to the left" onClick={() => stage.current?.spin(-40)}><RotateCcw className="size-3.5" /></button>
          <button type="button" className={turn} aria-label="Turn the truck to the right" onClick={() => stage.current?.spin(40)}><RotateCw className="size-3.5" /></button>
        </div>
      )}
      {children}
    </div>
  );
}
