"use client";

import { Bell, CalendarCheck2, CircleHelp, Search, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMe } from "@/lib/hooks";
import { ago } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api } from "@/store/api";

const ICONS = { PERSON: UserRound, ANSWER: CircleHelp, VISIT: CalendarCheck2, TEAM: Sparkles };

/** Search and news. They stand at the top of every page of the app. */
export function HeadTools() {
  const dispatch = useStoreDispatch();
  if (!usePathname().startsWith("/app")) return null;
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Find a person or a page" title="Find (⌘K)" onClick={() => dispatch(show("find"))}><Search /></Button>
      <Notices />
    </div>
  );
}

function Notices() {
  const [open, setOpen] = useState(false);
  const me = useMe();
  const { data = [] } = api.useNoticesQuery(undefined, { skip: !open });
  const [seen] = api.useSeenMutation();
  const n = me?.unseen ?? 0;
  return (
    <Popover open={open} onOpenChange={(o) => (setOpen(o), !o && n > 0 && void seen())}>
      <PopoverTrigger render={<Button variant="outline" size="icon" aria-label={n ? `News, ${n} new` : "News"} className="relative" />}>
        <Bell />{n > 0 && <span aria-hidden className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-page bg-warn" />}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 overflow-hidden rounded-2xl p-0">
        <p className="p-4 pb-2 font-semibold">News</p>
        <ul className="quiet-scroll max-h-[min(28rem,60dvh)] overflow-y-auto p-2 pt-0">
          {data.map((x) => {
            const Icon = ICONS[x.kind];
            return (
              <li key={x.id}>
                <Link href={x.href} onClick={() => setOpen(false)} className="ring-focus flex gap-2.5 rounded-xl p-2 hover:bg-panel">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4", x.fresh ? "bg-moss-soft text-moss-ink" : "bg-well text-soft")}><Icon aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{x.title}</span><span className="block truncate text-sm text-soft">{x.detail}</span></span>
                  <time className="shrink-0 text-xs text-soft">{ago(x.at)}</time>
                </Link>
              </li>
            );
          })}
          {!data.length && <li className="p-4 text-center text-sm text-soft">Nothing new.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
