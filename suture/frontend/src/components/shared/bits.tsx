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

const TONES: Record<Tone, [string, string]> = {
  warn: ["bg-warn-soft text-warn-ink", "bg-warn"],
  bad: ["bg-bad-soft text-bad-ink", "bg-bad"],
  good: ["bg-good-soft text-good", "bg-good"],
  info: ["bg-info-soft text-info-ink", "bg-info"],
  dark: ["bg-ink text-page", ""],
  plain: ["bg-well text-soft", ""],
};

/** A short state, like "On hold". */
export function Tag({ tone = "plain", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  const [look, dot] = TONES[tone];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium tracking-normal whitespace-nowrap", look, className)}>
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />}
      {children}
    </span>
  );
}

/** The state of something, looked up in one of the tables of lib/names. */
export function StateTag({ of, value, className }: { of: Record<string, Named>; value: string; className?: string }) {
  const { name, tone } = named(of, value);
  return <Tag tone={tone} className={className}>{name}</Tag>;
}

/** A white card. `icon` stands in front of its title. */
export function Panel({ title, icon: Icon, note, action, className, children, id }: { title?: React.ReactNode; icon?: LucideIcon; note?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("min-w-0 rounded-xl border bg-sheet p-4 sm:p-5", className)}>
      {(title || action) && (
        <header className="mb-4 flex min-h-7 items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">{Icon && <Icon className="size-4 shrink-0 text-green" aria-hidden />}{title}</h2>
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
        <h1 className="say max-w-[30ch] text-[1.75rem] leading-[1.15] sm:text-[2.125rem]">{title}</h1>
        {note && <p className="mt-2 max-w-[68ch] text-sm text-soft">{note}</p>}
      </div>
      {children && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Numbers side by side in one sheet, with a line between them. */
export function Figures({ className, children }: { className?: string; children: React.ReactNode }) {
  return <dl className={cn("mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-line xl:grid-cols-4", className)}>{children}</dl>;
}

/** One number with its name. `href` opens the page behind it. */
export function Figure({ label, value, href, children }: { label: string; value: React.ReactNode; href?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("relative min-w-0 bg-sheet p-4 sm:px-5", href && "hover:bg-muted")}>
      <dt className="truncate text-sm text-soft">{href ? <Link href={href} className="outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{label}</Link> : label}</dt>
      <dd className="mt-1"><span className="numeral text-[1.75rem] leading-9">{value}</span>{children && <span className="mt-0.5 block text-xs text-soft">{children}</span>}</dd>
    </div>
  );
}

/** Points up or down against the time before. `good` says which way is good news. */
export function Change({ value, unit = "%", good = "up" }: { value: number | null; unit?: string; good?: "up" | "down" }) {
  if (value === null || value === 0) return null;
  return <span className={cn("figure font-medium", (value > 0) === (good === "up") ? "text-good" : "text-bad-ink")}>{value > 0 ? "+" : "−"}{Math.abs(value)}{unit}</span>;
}

/* Soft tints for people, picked from the name, so the same person always looks the same. */
const TINTS = ["#cfe8da", "#d5e0f3", "#f3e2bf", "#e7d7ea", "#cbe5e6", "#f2d7cd"];
export function PersonMark({ name, className }: { name: string; className?: string }) {
  const tint = TINTS[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
  return <span aria-hidden style={{ background: tint }} className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-[#12201a]", className)}>{initials(name)}</span>;
}

/** A person with a second line under the name. */
export function Person({ name, sub, className }: { name: string; sub?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <PersonMark name={name} />
      <span className="min-w-0"><span className="block truncate font-medium">{name}</span>{sub && <span className="block truncate text-xs text-soft">{sub}</span>}</span>
    </span>
  );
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

export function Failed({ error, retry }: { error: unknown; retry?: () => void }) {
  const status = (error as Problem | undefined)?.status;
  const gone = status === 404 || status === 403;
  return (
    <div role="alert" className="grid justify-items-center gap-2 rounded-xl border bg-sheet px-6 py-12 text-center">
      <CircleAlert className="size-6 text-bad-ink" aria-hidden />
      <p className="font-medium">{status === 403 ? "Not part of your role" : gone ? "Nothing here" : "This didn’t load"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{messageOf(error)}</p>
      {gone ? (
        <Button variant="outline" nativeButton={false} render={<Link href="/app" />}>Go to the overview</Button>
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
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl border bg-sheet" />)}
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
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 bg-sheet pl-9" />
    </div>
  );
}

/** A row of choices where one is picked. */
export function Choices<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg bg-well p-0.5 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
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
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm text-soft">
      <Button variant="outline" disabled={page === 0} onClick={() => onChange(page - 1)}>Back</Button>
      <span className="figure">Page {page + 1} of {pages}</span>
      <Button variant="outline" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>Next</Button>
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

/** A small round pick-list for a toolbar. */
export function Filter({ label, value, onChange, options, all }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; all?: string }) {
  const items = all ? [{ value: "", label: all }, ...options] : options;
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v ?? ""))} items={items}>
      <SelectTrigger aria-label={label} className="h-9! bg-sheet px-3 data-placeholder:text-ink dark:bg-sheet"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}
