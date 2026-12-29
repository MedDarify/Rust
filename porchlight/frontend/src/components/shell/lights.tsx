"use client";

import { Switch } from "@/components/ui/switch";
import { useMe } from "@/lib/hooks";
import { act } from "@/lib/act";
import { api } from "@/store/api";
import { LogoMark } from "./logo";
import { cn } from "cn";

/** The switch for the whole team. Out means: nobody answers, writes or calls. */
export function Lights({ className }: { className?: string }) {
  const me = useMe();
  const [turn] = api.useLightsMutation();
  if (!me) return null;
  const on = !me.shop.paused;
  return (
    <div className={cn("flex items-center gap-2.5 rounded-xl p-2.5 transition-colors duration-500", on ? "bg-[color-mix(in_oklab,var(--lamp),var(--sheet)_78%)] dark:bg-[color-mix(in_oklab,var(--lamp),var(--sheet)_86%)]" : "bg-well", className)}>
      <LogoMark on={on} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-sm font-semibold">{on ? "The light is on" : "Lights out"}</p>
        <p className="mt-0.5 text-xs text-soft">{on ? "Your AI team answers" : "Nobody answers"}</p>
      </div>
      <Switch checked={on} aria-label="Your AI team answers" onCheckedChange={(v) => void act(turn(v), v ? "The light is on. Your team is back." : "Lights out. Your team stopped.")} />
    </div>
  );
}
