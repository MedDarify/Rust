"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { ROOMS } from "@/lib/names";
import type { Room } from "@/lib/types";
import type { ClinicStage } from "./clinic";

/** The 3D floor of a clinic, with a real button on every room. Without WebGL the list next to it still says everything. */
export function ClinicView({ rooms, queue, picked, onPick, className }: { rooms: Room[]; queue: number; picked: string; onPick: (id: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<ClinicStage | null>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const now = useRef({ rooms, queue, picked });
  const { resolvedTheme } = useTheme();
  const [failed, setFailed] = useState(false);
  const plan = rooms.map((r) => r.id).join();
  useEffect(() => {
    now.current = { rooms, queue, picked };
    stage.current?.set(rooms, queue);
    stage.current?.pick(picked);
  }, [rooms, queue, picked]);
  useEffect(() => {
    let gone = false;
    import("./clinic").then(({ ClinicStage }) => {
      if (gone || !box.current) return;
      try {
        stage.current = new ClinicStage(box.current, now.current.rooms, resolvedTheme === "dark", (spots) => {
          for (const s of spots) {
            const el = tags.current.get(s.id);
            const edge = el && box.current ? el.offsetWidth / 2 + 6 : 0;
            if (el && box.current) el.style.transform = `translate(${Math.max(edge, Math.min(box.current.clientWidth - edge, s.x))}px, ${s.y}px) translate(-50%, -50%)`;
          }
        });
        stage.current.set(now.current.rooms, now.current.queue);
        stage.current.pick(now.current.picked);
        box.current.dataset.ready = "yes";
      } catch {
        setFailed(true);
      }
    }).catch(() => setFailed(true));
    return () => {
      gone = true;
      stage.current?.close();
      stage.current = null;
    };
  }, [plan, resolvedTheme]);
  if (failed) return null;
  return (
    <div ref={box} data-stage className={cn("group relative touch-pan-y cursor-grab overflow-hidden rounded-xl border bg-gradient-to-b from-sheet to-well select-none active:cursor-grabbing", className)}>
      {rooms.map((r) => (
        <button key={r.id} ref={(el) => { if (el) tags.current.set(r.id, el); else tags.current.delete(r.id); }} type="button" aria-pressed={picked === r.id} onClick={() => onPick(picked === r.id ? "" : r.id)} className={cn("ring-focus absolute top-0 left-0 flex h-6 items-center gap-1.5 rounded-md border bg-sheet px-1.5 text-xs font-medium whitespace-nowrap opacity-0 shadow-sm transition-opacity group-data-[ready]:opacity-100", picked === r.id && "border-ink")}>
          <span aria-hidden className="size-2 rounded-full" style={{ background: ROOMS[r.state]?.color }} />{r.name}<span className="sr-only">, {ROOMS[r.state]?.name}</span>
        </button>
      ))}
    </div>
  );
}
