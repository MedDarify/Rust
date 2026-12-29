"use client";

import { CircleAlert, RotateCw, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { initials } from "@/lib/format";
import { named, type Named, type Tone } from "@/lib/names";
import { messageOf, type Problem } from "@/lib/problem";

const TONES: Record<Tone, string> = {
  warn: "bg-warn-soft text-warn-ink",
  bad: "bg-bad-soft text-bad-ink",
  good: "bg-good-soft text-good",
  brand: "bg-tint text-brand-ink",
  dark: "bg-ink text-sheet",
  lime: "bg-lime text-lime-ink",
  plain: "bg-well text-soft",
};

/** A short state, like "At risk". */
export function Tag({ tone = "plain", icon: Icon, className, children }: { tone?: Tone; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium tracking-normal whitespace-nowrap", TONES[tone], className)}>{Icon && <Icon className="size-3" aria-hidden />}{children}</span>;
}

/** The state of something, looked up in one of the tables of lib/names. */
export function StateTag({ of, value, className }: { of: Record<string, Named>; value: string; className?: string }) {
  const { name, tone } = named(of, value);
  return <Tag tone={tone} className={className}>{name}</Tag>;
}

/** A warm grey area with a title. White cards lie inside it. */
export function Panel({ title, note, action, tone = "plain", className, children, id }: { title?: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; tone?: "plain" | "agent" | "white"; className?: string; children?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("min-w-0 rounded-2xl p-4 sm:p-5", tone === "agent" ? "bg-tint" : tone === "white" ? "border bg-sheet" : "bg-panel", className)}>
      {(title || action) && (
        <header className="mb-3.5 flex min-h-7 items-start justify-between gap-3">
          <div className="min-w-0 pt-1">
            {title && <h2 className="text-[0.9375rem] leading-tight font-medium">{title}</h2>}
            {note && <p className="mt-1 text-[0.8125rem] text-soft">{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
/** A white card inside a panel. */
export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("min-w-0 rounded-xl bg-sheet p-3.5", className)} {...props} />;
}

/** Numbers side by side, with a thin line between them. */
export function Figures({ className, children }: { className?: string; children: React.ReactNode }) {
  return <dl className={cn("mb-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none [&>*+*]:xl:border-l [&>*+*]:xl:pl-6", className)}>{children}</dl>;
}
/** One number with its name. `href` opens the page behind it. */
export function Figure({ label, value, chip, href, children, className }: { label: string; value: React.ReactNode; chip?: React.ReactNode; href?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <dt className="truncate text-[0.8125rem] text-soft">{href ? <Link href={href} className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-lg hover:text-ink focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{label}</Link> : label}</dt>
      <dd className="mt-0.5"><span className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="thin figure text-[2.25rem] leading-10">{value}</span>{chip}</span>{children && <span className="mt-1 block text-xs text-soft">{children}</span>}</dd>
    </div>
  );
}
/** The same in a panel of its own. */
export function Tile({ className, ...props }: React.ComponentProps<typeof Figure>) {
  return <Figure className={cn("rounded-2xl bg-panel p-4", className)} {...props} />;
}

/** A small chip against the time before. Lime is better, red is worse. `good` says which way is good news. */
export function Change({ value, unit = "%", good = "up" }: { value: number | null; unit?: string; good?: "up" | "down" }) {
  if (value === null || value === 0) return null;
  return <Tag tone={(value > 0) === (good === "up") ? "lime" : "bad"} className="figure">{value > 0 ? "+" : "−"}{Math.abs(value)}{unit}</Tag>;
}

/* Soft tints for people, picked from the name, so the same person always looks the same. */
const TINTS = ["#d9d0fb", "#dcefa0", "#f4dfa8", "#cfe3e1", "#f3cfc7", "#dcdcd4"];
export function PersonMark({ name, className }: { name: string; className?: string }) {
  const tint = TINTS[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
  return <span aria-hidden style={{ background: tint }} className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-[#131312]", className)}>{initials(name)}</span>;
}

/** A person with a second line under the name. */
export function Person({ name, sub, className }: { name: string; sub?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <PersonMark name={name} />
      <span className="min-w-0 leading-snug"><span className="block truncate font-medium">{name}</span>{sub && <span className="block truncate text-xs text-soft">{sub}</span>}</span>
    </span>
  );
}

export function Empty({ title, children, action, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid justify-items-center gap-1 rounded-2xl border border-dashed border-input px-6 py-10 text-center", className)}>
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-[46ch] text-sm text-soft">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Failed({ error, retry }: { error: unknown; retry?: () => void }) {
  const status = (error as Problem | undefined)?.status;
  const gone = status === 404 || status === 403;
  return (
    <div role="alert" className="grid justify-items-center gap-2 rounded-2xl bg-panel px-6 py-12 text-center">
      <CircleAlert className="size-6 text-bad-ink" aria-hidden />
      <p className="font-medium">{status === 403 ? "Not part of your role" : gone ? "Nothing here" : "This didn’t load"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{messageOf(error)}</p>
      {gone ? (
        <Button variant="outline" nativeButton={false} render={<Link href="/app" />}>Go to the first page</Button>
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
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl bg-panel" />)}
    </div>
  );
}

/** Shows the loading and error states of a query, then the page. New numbers replace old ones without a flash. */
export function Load<T>({ q, rows, children }: { q: { data?: T; error?: unknown; refetch: () => unknown }; rows?: number; children: (data: T) => React.ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />;
  return <Loading rows={rows} />;
}

export function SearchField({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-soft" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-full border-transparent bg-panel pl-9" />
    </div>
  );
}

/** A row of choices where one is picked. */
export function Choices<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-panel p-0.5 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
            value === o.value ? "bg-sheet font-medium text-ink shadow-sm dark:bg-line" : "text-soft hover:text-ink",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="figure text-xs text-soft">{o.count.toLocaleString("en-US")}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages of this list" className="mt-4 flex items-center justify-between gap-3 text-sm text-soft">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>Back</Button>
      <span className="figure">Page {page} of {pages}</span>
      <Button variant="outline" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2.5 text-[0.8125rem] last:border-0">
      <dt className="text-soft">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}

/** A small round pick-list for a toolbar. */
export function Filter({ label, value, onChange, options, all }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; all?: string }) {
  const items = all ? [{ value: "", label: all }, ...options] : options;
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v ?? ""))} items={items}>
      <SelectTrigger aria-label={label} className="h-9! rounded-full border-transparent bg-panel px-3.5 text-[0.8125rem] data-placeholder:text-ink dark:bg-panel"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/** The colored square of a customer, with the first letter. */
export function Brand({ name, color, className }: { name: string; color: string; className?: string }) {
  return <span aria-hidden style={{ background: color }} className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold text-white", className)}>{name.trim()[0]}</span>;
}
/** A key with its value, one under the other. */
export function Pair({ label, children, className, tone }: { label: string; children: React.ReactNode; className?: string; tone?: Tone }) {
  return <div className={cn("min-w-0", className)}><dt className="text-xs text-soft">{label}</dt><dd className={cn("mt-0.5 text-[0.8125rem] font-medium", tone === "bad" && "text-bad-ink", tone === "warn" && "text-warn-ink", tone === "good" && "text-good", tone === "brand" && "text-brand-ink")}>{children}</dd></div>;
}
/** A row of small steps that fills up. */
export function Steps({ value, of = 5, className, tone = "brand" }: { value: number; of?: number; className?: string; tone?: "brand" | "lime" | "warn" }) {
  return <span aria-hidden className={cn("flex gap-1", className)}>{Array.from({ length: of }, (_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full", i < Math.round(value * of) ? (tone === "brand" ? "bg-[var(--c1)]" : tone === "lime" ? "bg-lime" : "bg-warn") : "bg-quiet")} />)}</span>;
}
