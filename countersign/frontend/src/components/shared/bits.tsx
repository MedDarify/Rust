"use client";

import { ArrowDown, ArrowUp, ArrowUpRight, CircleAlert, RotateCw, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { AGENTS, CHANNELS, type Tone } from "@/lib/names";
import type { AgentKind, ChannelKind } from "@/lib/types";
import { initials } from "@/lib/format";

const TONES: Record<Tone, [string, string]> = {
  warn: ["bg-warn-soft text-warn-ink", "bg-warn"],
  bad: ["bg-bad-soft text-bad-ink", "bg-bad"],
  good: ["bg-good-soft text-good", "bg-good"],
  plain: ["bg-secondary text-soft", ""],
};

/** A short state, like "On hold". */
export function Tag({ tone = "plain", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  const [look, dot] = TONES[tone];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium tracking-normal whitespace-nowrap", look, className)}>
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />}
      {children}
    </span>
  );
}

/** Change against the time before. `good` says which way is good news. */
export function Delta({ value, good = "up", note, className }: { value: number | null; good?: "up" | "down"; note?: string; className?: string }) {
  if (value === null) return <span className={cn("text-xs text-soft", className)}>{note ? `No numbers yet ${note}` : "New"}</span>;
  const up = value >= 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-soft", className)}>
      <span className={cn("figure inline-flex h-5.5 items-center gap-0.5 rounded-full px-2 font-semibold", value === 0 ? "bg-secondary text-soft" : up === (good === "up") ? "bg-good-soft text-good" : "bg-bad-soft text-bad-ink")}>
        <Icon className="size-3" aria-hidden />
        {Math.abs(value)}%<span className="sr-only">{up ? " up" : " down"}</span>
      </span>
      {note}
    </span>
  );
}

/** A white card. `icon` stands in front of its title. */
export function Panel({ title, icon: Icon, note, action, className, children, id }: { title?: React.ReactNode; icon?: LucideIcon; note?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("min-w-0 rounded-xl bg-sheet p-4 lift sm:p-5", className)}>
      {(title || action) && (
        <header className="mb-4 flex min-h-7 items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <h2 className="flex items-center gap-2 font-semibold">{Icon && <Icon className="size-4.5 shrink-0" aria-hidden />}{title}</h2>
            {note && <p className="mt-0.5 text-sm text-soft">{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, note, children }: { title: React.ReactNode; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="wide text-2xl leading-8 font-semibold">{title}</h1>
        {note && <p className="mt-1 max-w-[68ch] text-sm text-soft">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** A row of number cards. */
export function Figures({ className, children }: { className?: string; children: React.ReactNode }) {
  return <dl className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</dl>;
}

const TILES = { brand: "bg-brand-soft text-good", ink: "bg-ink text-page", warn: "bg-warn-soft text-warn-ink", plain: "bg-secondary text-ink" };
export type TileTone = keyof typeof TILES;
export function Tile({ icon: Icon, tone = "brand", className }: { icon: LucideIcon; tone?: TileTone; className?: string }) {
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg", TILES[tone], className)}><Icon className="size-4.5" /></span>;
}

/** One number with its name, on its own card. `chart` stands beside the number, `href` opens the page behind it. */
export function Figure({ label, value, icon, tone, chart, href, children, className }: { label: string; value: React.ReactNode; icon?: LucideIcon; tone?: TileTone; chart?: React.ReactNode; href?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative flex min-w-0 flex-col rounded-xl bg-sheet p-4 lift", className)}>
      <dt className="flex min-h-9 items-center gap-2.5 text-sm leading-tight font-medium">
        {icon && <Tile icon={icon} tone={tone} className="max-sm:hidden" />}
        <span className="min-w-0 flex-1">{label}</span>
        {href && <Link href={href} aria-label={`Open ${label.toLowerCase()}`} className="grid size-8 shrink-0 place-items-center rounded-full border text-soft outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"><ArrowUpRight className="size-4" aria-hidden /></Link>}
      </dt>
      <dd className="flex items-end justify-between gap-3 pt-3"><span className="numeral text-[1.75rem] leading-9 sm:text-[2rem]">{value}</span>{chart}</dd>
      {children && <dd className="mt-1.5 flex min-h-5.5 flex-wrap items-center gap-x-1 text-xs text-soft">{children}</dd>}
    </div>
  );
}

export function AgentMark({ kind, className }: { kind: AgentKind; className?: string }) {
  const { icon: Icon, color, name } = AGENTS[kind];
  return (
    <span title={`${name} agent`} className={cn("grid size-7 shrink-0 place-items-center rounded-lg", className)} style={{ background: `color-mix(in oklab, ${color} 14%, var(--sheet))`, color: `color-mix(in oklab, ${color} 80%, var(--ink))` }}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function ChannelIcon({ kind, className }: { kind: ChannelKind; className?: string }) {
  const { icon: Icon } = CHANNELS[kind];
  return <Icon className={className} aria-hidden />;
}

export function PersonMark({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-ink", className)}>{initials(name)}</span>;
}

export function Empty({ title, children, action, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid justify-items-center gap-1 rounded-xl border border-dashed border-input px-6 py-10 text-center", className)}>
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-[46ch] text-sm text-soft">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Failed({ error, retry }: { error: Error; retry?: () => void }) {
  const gone = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="grid justify-items-center gap-2 rounded-xl bg-sheet lift px-6 py-12 text-center">
      <CircleAlert className="size-6 text-bad-ink" aria-hidden />
      <p className="font-medium">{gone ? "Nothing here" : "This didn't load"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{error.message}</p>
      {gone ? (
        <Button variant="outline" nativeButton={false} render={<Link href="/app" />}>Go home</Button>
      ) : (
        retry && <Button variant="outline" onClick={retry}><RotateCw />Try again</Button>
      )}
    </div>
  );
}

export function Loading({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" className={cn("grid gap-3", className)}>
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl bg-sheet lift" />)}
    </div>
  );
}

/** Shows the loading and error states of a query, then the page. */
export function Load<T>({ q, rows, children }: { q: { data: T | undefined; error: Error | null; refetch: () => unknown }; rows?: number; children: (data: T) => React.ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />;
  return <Loading rows={rows} />;
}

export function SearchField({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-soft" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-full bg-sheet pl-9" />
    </div>
  );
}

/** A row of choices where one is picked. */
export function Choices<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-secondary p-1 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
            value === o.value ? "bg-sheet font-medium text-ink shadow-sm dark:bg-line" : "text-soft hover:text-ink",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className={"figure text-xs text-soft"}>{o.count.toLocaleString("en-US")}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm text-soft">
      <Button variant="outline" disabled={page === 0} onClick={() => onChange(page - 1)}>Newer</Button>
      <span className="figure">Page {page + 1} of {pages}</span>
      <Button variant="outline" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>Older</Button>
    </nav>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-0">
      <dt className="text-soft">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}
