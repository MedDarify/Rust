"use client";

import { Bell, Search } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Orb } from "@/components/art/logo";
import { count, plural } from "@/lib/format";
import { showDrawer, showFinder, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";

export type Crumb = { name: string; href?: string };

/** The head of every page: where you are, a big light title, and what you can do here. */
export function Page({ crumbs, title, tag, note, watch, actions, children }: { crumbs?: Crumb[]; title: React.ReactNode; tag?: React.ReactNode; note?: React.ReactNode; watch?: boolean; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="relative mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-sm:pr-22">
          {crumbs && (
            <nav aria-label="Where you are" className="mb-1">
              <ol className="flex flex-wrap gap-1.5 text-xs text-soft">{crumbs.map((c, i) => <li key={c.name} className="flex gap-1.5">{i > 0 && <span aria-hidden>/</span>}{c.href ? <Link href={c.href} className="ring-focus rounded-sm hover:text-ink">{c.name}</Link> : c.name}</li>)}</ol>
            </nav>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="thin text-[2rem] leading-tight sm:text-[2.375rem]">{title}</h1>{tag}</div>
          {note && <p className="mt-1 max-w-[70ch] text-sm text-soft">{note}</p>}
        </div>
        <Tools watch={watch}>{actions}</Tools>
      </header>
      {children}
    </>
  );
}

function Tools({ watch, children }: { watch?: boolean; children?: React.ReactNode }) {
  const dispatch = useStoreDispatch();
  const fresh = useStoreState((s) => s.ui.fresh);
  const live = useStoreState((s) => s.ui.live);
  const { data: badges } = api.useBadgesQuery();
  return (
    <div data-no-print className={cn("flex flex-wrap items-center gap-2 max-sm:w-full", !children && !watch && "max-sm:contents")}>
      <button type="button" onClick={() => dispatch(showFinder(true))} className="ring-focus flex h-9 items-center gap-2 rounded-full bg-panel pr-1.5 pl-3 text-[0.8125rem] text-soft hover:text-ink max-sm:absolute max-sm:top-0 max-sm:right-11 max-sm:w-9 max-sm:justify-center max-sm:p-0 xl:min-w-60">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 text-left whitespace-nowrap max-sm:sr-only">Find anything</span>
        <kbd aria-hidden className="rounded-full bg-sheet px-2 py-0.5 font-sans text-xs max-sm:hidden">⌘K</kbd>
      </button>
      {watch && badges && (
        <button type="button" onClick={() => dispatch(showDrawer("asks"))} className="ring-focus flex h-9 items-center gap-2 rounded-full bg-tint pr-3.5 pl-1 text-[0.8125rem] font-medium">
          <Orb live={live} />Watching {count(badges.watching)}
          {badges.agents > 0 && <span className="border-l border-tint-line pl-2 text-brand-ink">{plural(badges.agents, "question")}</span>}
        </button>
      )}
      {children}
      <button type="button" onClick={() => dispatch(showDrawer("news"))} aria-label={fresh ? `News, ${fresh} new` : "News"} className={cn("ring-focus grid size-9 place-items-center rounded-full border bg-sheet hover:bg-muted max-sm:absolute max-sm:top-0 max-sm:right-0 sm:relative")}>
        <Bell className="size-4" aria-hidden />
        {fresh > 0 && <span aria-hidden className="figure absolute -top-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c93a26] px-1 text-[0.6875rem] font-medium text-white">{Math.min(99, fresh)}</span>}
      </button>
    </div>
  );
}
