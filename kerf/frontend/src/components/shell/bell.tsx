"use client";

import { Bell as BellIcon, CircleStop, Clock3, Microscope } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AgentMark } from "@/components/shared/bits";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { plural } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { agentOf } from "@/lib/names";
import { ago } from "@/lib/time";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

const DOT = "grid size-9 shrink-0 place-items-center rounded-full";

/** What needs a person now: machines that stand still, late orders, and suggestions this role may decide. */
export function Bell({ className }: { className: string }) {
  const { data } = api.useHomeQuery(undefined, POLL);
  const can = useCan();
  const [open, setOpen] = useState(false);
  const down = data?.floor?.centers.filter((c) => c.state === "DOWN") ?? [];
  const late = can("production") ? (data?.production?.lateOrders ?? 0) : 0;
  const measure = can("quality", "edit") ? (data?.production?.pendingInspections ?? 0) : 0;
  const mine = data?.agents?.suggestions.filter((s) => can(agentOf(s.agent).area, "edit")) ?? [];
  const n = down.length + (late ? 1 : 0) + (measure ? 1 : 0) + mine.length;
  const close = () => setOpen(false);
  const row = "ring-focus flex gap-3 rounded-xl p-2.5 text-sm hover:bg-muted";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(className, "relative")} aria-label={n ? `Needs you, ${n}` : "Needs you"}>
        <BellIcon className="size-4.5" aria-hidden />
        {n > 0 && <span aria-hidden className="figure absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.625rem] font-semibold text-white dark:text-black">{n}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 rounded-2xl p-0">
        <PopoverTitle className="border-b px-4 py-3 font-semibold">Needs you</PopoverTitle>
        {n ? (
          <ul className="max-h-[min(28rem,60dvh)] overflow-y-auto p-1.5">
            {down.map((c) => <li key={c.id}><Link href={`/app/work-centers/${c.id}`} onClick={close} className={row}><span aria-hidden className={cn(DOT, "bg-bad-soft text-bad-ink")}><CircleStop className="size-4" /></span><span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className="font-medium">{c.name} stands still</span><time dateTime={c.stateSince} className="shrink-0 text-xs text-soft">{ago(c.stateSince)}</time></span><span className="block text-xs text-soft">{c.stateNote || "No reason given"}</span></span></Link></li>)}
            {late > 0 && <li><Link href="/app/production?status=LATE" onClick={close} className={row}><span aria-hidden className={cn(DOT, "bg-warn-soft text-warn-ink")}><Clock3 className="size-4" /></span><span className="self-center font-medium">{plural(late, "work order is", "work orders are")} late</span></Link></li>}
            {measure > 0 && <li><Link href="/app/quality" onClick={close} className={row}><span aria-hidden className={cn(DOT, "bg-info-soft text-info-ink")}><Microscope className="size-4" /></span><span className="self-center font-medium">{plural(measure, "inspection waits", "inspections wait")} for a measurement</span></Link></li>}
            {mine.map((s) => <li key={s.id}><Link href="/app/agents" onClick={close} className={row}><AgentMark kind={s.agent} /><span className="min-w-0 flex-1"><span className="font-medium">{s.title}</span><span className="line-clamp-2 block text-xs text-soft">{s.reason}</span></span></Link></li>)}
          </ul>
        ) : <p className="px-4 py-8 text-center text-sm text-soft">{data ? "Nothing needs you right now." : "Loading"}</p>}
      </PopoverContent>
    </Popover>
  );
}
