"use client";

import { Bell as BellIcon, FlaskConical } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { AgentMark } from "@/components/shared/bits";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { ago } from "@/lib/time";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

export function Bell({ className }: { className: string }) {
  const { data } = api.useBellQuery(undefined, POLL);
  const [seen] = api.useSeenBellMutation();
  const [open, setOpen] = useState(false);
  const fresh = data?.new ?? 0;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && fresh) seen();
      }}
    >
      <PopoverTrigger className={cn(className, "relative")} aria-label={fresh ? `Notifications, ${fresh} new` : "Notifications"}>
        <BellIcon className="size-4.5" aria-hidden />
        {fresh > 0 && <span aria-hidden className="figure absolute -top-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[0.625rem] font-semibold text-white dark:text-black">{fresh > 99 ? "99+" : fresh}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 rounded-2xl p-0">
        <PopoverTitle className="border-b px-4 py-3 font-semibold">Notifications</PopoverTitle>
        {data?.items.length ? (
          <ul className="max-h-[min(26rem,60dvh)] overflow-y-auto p-1.5">
            {data.items.map((n) => (
              <li key={n.id}>
                <Link href={n.href} onClick={() => setOpen(false)} className="ring-focus flex gap-3 rounded-xl p-2.5 hover:bg-muted">
                  {n.agent ? <AgentMark kind={n.agent} /> : <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-warn-soft text-warn-ink"><FlaskConical className="size-4" /></span>}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="flex justify-between gap-2"><span className="font-medium">{n.title}</span><time dateTime={n.at} className="shrink-0 text-xs text-soft">{ago(n.at)}</time></span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-soft">{n.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-8 text-center text-sm text-soft">{data ? "Nothing needs you right now." : "Loading"}</p>}
      </PopoverContent>
    </Popover>
  );
}
