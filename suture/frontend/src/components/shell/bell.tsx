"use client";

import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useCan } from "@/lib/hooks";
import type { Area } from "@/lib/types";
import { api } from "@/store/api";

/** The findings this person may decide about. */
export function Bell({ className }: { className: string }) {
  const can = useCan();
  const { data } = api.useFindingsQuery(undefined, { skip: !can("intelligence") });
  const [open, setOpen] = useState(false);
  if (!can("intelligence")) return null;
  const mine = data?.open.filter((f) => can(f.area as Area, "edit")) ?? [];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(className, "relative")} aria-label={mine.length ? `Waits for you, ${mine.length}` : "Waits for you"}>
        <BellIcon className="size-4.5" aria-hidden />
        {mine.length > 0 && <span aria-hidden className="figure absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[0.625rem] font-semibold text-white dark:text-black">{mine.length}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0">
        <PopoverTitle className="border-b px-4 py-3 font-semibold">Waits for you</PopoverTitle>
        {mine.length ? (
          <ul className="max-h-[min(28rem,60dvh)] divide-y overflow-y-auto">
            {mine.map((f) => <li key={f.id}><Link href={`/app/intelligence/${f.id}`} onClick={() => setOpen(false)} className="ring-focus block px-4 py-3 text-sm hover:bg-muted"><span className="block font-medium">{f.title}</span><span className="mt-0.5 line-clamp-2 text-xs text-soft">{f.summary}</span></Link></li>)}
          </ul>
        ) : <p className="px-4 py-8 text-center text-sm text-soft">{data ? "Nothing waits for you right now." : "Loading"}</p>}
      </PopoverContent>
    </Popover>
  );
}
