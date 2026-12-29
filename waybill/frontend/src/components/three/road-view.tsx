"use client";

import { useTheme } from "next-themes";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { cn } from "cn";
import type { Choice, Moment, RoadStage } from "./road-stage";

/** On a wide screen the drive stands right of the words, on a phone it fills its own box. */
const roomIn = (w: number) => (w >= 1024 ? { left: 0.5, right: 0.78, top: 0.15, bottom: 0.9 } : { left: 0.24, right: 0.84, top: 0.09, bottom: 0.88 });

/** The model of the roads. What it shows also stands as text beside it. */
export function RoadView({ choice, onMove, label, className }: { choice: Choice; onMove: (m: Moment) => void; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<RoadStage | null>(null);
  const dark = useTheme().resolvedTheme === "dark";
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const now = useRef(choice);
  const tell = useEffectEvent(onMove);

  useEffect(() => {
    now.current = choice;
    stage.current?.go(choice);
  }, [choice]);

  useEffect(() => {
    let gone = false;
    import("./road-stage").then(({ RoadStage: Maker }) => {
      if (gone || !box.current) return;
      stage.current = new Maker(box.current, dark, roomIn, (m) => tell(m));
      if (now.current !== "ask") stage.current.go(now.current);
      setState("ready");
    }).catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      stage.current?.close();
      stage.current = null;
    };
  }, [dark]);

  return <div ref={box} role="img" aria-label={label} data-state={state} className={cn("overflow-hidden motion-safe:transition-opacity motion-safe:duration-1000", state === "ready" ? "opacity-100" : "opacity-0", className)} />;
}
