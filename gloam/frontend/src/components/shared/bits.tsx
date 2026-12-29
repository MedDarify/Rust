"use client";

import { CircleAlert, type LucideIcon, RotateCw, Search } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useId } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { initials } from "@/lib/format";
import { useCountUp } from "@/lib/hooks";
import { type Tone, tintOf } from "@/lib/names";
import { messageOf, type Problem } from "@/lib/problem";

const TONES: Record<Tone, string> = {
  warn: "bg-warn-soft text-warn-ink",
  bad: "bg-bad-soft text-bad-ink",
  good: "bg-good-soft text-good",
  brand: "bg-tint text-brand-ink",
  dark: "bg-brand text-brand-on",
  plain: "bg-well text-soft",
};
/** A short state, like "Waits for you". */
export function Tag({ tone = "plain", icon: Icon, className, children }: { tone?: Tone; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium tracking-normal whitespace-nowrap", TONES[tone], className)}>{Icon && <Icon className="size-3" aria-hidden />}{children}</span>;
}

/** The title of a page. The room on the right is for the round buttons that float there. */
export function PageHead({ title, note, action, back }: { title: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; back?: { href: string; name: string } }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 lg:pt-1">
      <div className="min-w-0 lg:max-w-[60%]">
        {back && <Link href={back.href} className="ring-focus mb-2 inline-block rounded-sm text-sm text-soft underline-offset-4 hover:text-ink hover:underline">{back.name}</Link>}
        <h1 className="display text-[1.75rem] break-words sm:text-[2rem]">{title}</h1>
        {note && <p className="mt-2 max-w-[78ch] text-[0.9375rem] text-soft">{note}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

/** A pane of glass with a title. */
export function Panel({ title, note, action, className, children, id }: { title?: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; className?: string; children?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("glass min-w-0 rounded-2xl p-4 sm:p-5", className)}>
      {(title || action) && (
        <header className="mb-4 flex min-h-8 items-start justify-between gap-3">
          <div className="min-w-0 pt-1">
            {title && <h2 className="text-base leading-tight font-medium">{title}</h2>}
            {note && <p className="mt-1 text-[0.8125rem] text-soft">{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PersonMark({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden style={{ background: tintOf(name) }} className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-[#16171d]", className)}>{initials(name)}</span>;
}
/** A square with an icon, in the colour of its kind. */
export function KindMark({ icon: Icon, color, className }: { icon: LucideIcon; color: string; className?: string }) {
  return <span aria-hidden style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color: `color-mix(in oklab, ${color} 78%, var(--ink))` }} className={cn("grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-[1.125rem]", className)}><Icon /></span>;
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

export function Failed({ error, retry, home = true }: { error: unknown; retry?: () => void; home?: boolean }) {
  const status = (error as Problem | undefined)?.status;
  const gone = status === 404 || status === 403;
  return (
    <div role="alert" className="glass grid justify-items-center gap-2 rounded-2xl px-6 py-12 text-center">
      <CircleAlert className="size-6 text-bad-ink" aria-hidden />
      <p className="font-medium">{status === 403 ? "Not part of your role" : gone ? "Nothing here" : "This didn’t load"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{messageOf(error)}</p>
      {gone ? home && <Button variant="outline" className="mt-2" nativeButton={false} render={<Link href="/app" />}>Go to the first page</Button> : retry && <Button variant="outline" className="mt-2" onClick={retry}><RotateCw />Try again</Button>}
    </div>
  );
}

export function Loading({ rows = 3, className, height = "h-28" }: { rows?: number; className?: string; height?: string }) {
  return (
    <div role="status" className={cn("grid gap-3", className)}>
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={cn("rounded-2xl bg-[var(--glass)]", height)} />)}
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
      <Search className="pointer-events-none absolute top-1/2 left-3.5 z-[1] size-4 -translate-y-1/2 text-soft" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-full border-transparent bg-[var(--glass-strong)] pl-10 dark:bg-well" />
    </div>
  );
}

/** A row of choices where one is picked. The white pill slides to it. */
export function Choices<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; className?: string }) {
  const id = useId();
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[i].value);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={move} className={cn("flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-well p-0.5 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)} className={cn("relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset", value === o.value ? "font-medium text-ink" : "text-soft hover:text-ink")}>
          {value === o.value && <motion.span layoutId={id} transition={{ type: "spring", stiffness: 480, damping: 38 }} className="absolute inset-0 rounded-full bg-sheet shadow-sm dark:bg-white/16" />}
          <span className="relative inline-flex items-center gap-1.5">{o.label}{o.count !== undefined && <span className="figure text-xs font-normal text-soft">{o.count.toLocaleString("en-US")}</span>}</span>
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
    <div className="flex items-baseline justify-between gap-4 border-b py-2.5 text-sm last:border-0">
      <dt className="shrink-0 text-soft">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}

/** A small round pick-list for a toolbar. */
export function Filter({ label, value, onChange, options, all }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; all?: string }) {
  const items = all ? [{ value: "", label: all }, ...options] : options;
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v ?? ""))} items={items}>
      <SelectTrigger aria-label={label} className="h-9! rounded-full border-transparent bg-[var(--glass-strong)] px-3.5 text-[0.8125rem] data-placeholder:text-ink dark:bg-well"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/** One number with its name. It counts up once. */
export function Stat({ label, value, show, children, className }: { label: string; value: number; show: (n: number) => string; children?: React.ReactNode; className?: string }) {
  const at = useCountUp(value);
  return (
    <div className={cn("glass rounded-2xl p-4", className)}>
      <dt className="text-[0.8125rem] text-soft">{label}</dt>
      <dd><span aria-hidden className="display figure mt-1.5 block text-[1.75rem]">{show(at)}</span><span className="sr-only">{show(value)}</span>{children && <span className="mt-1 block text-xs text-soft">{children}</span>}</dd>
    </div>
  );
}
/** How full something is. */
export function Meter({ value, of, label, className }: { value: number; of: number; label: string; className?: string }) {
  const part = of ? Math.min(1, value / of) : 0;
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={Math.min(value, of)} className={cn("h-1.5 overflow-hidden rounded-full bg-well", className)}>
      <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: part }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className={cn("h-full origin-left rounded-full", part > 0.9 ? "bg-warn" : "bg-brand")} />
    </div>
  );
}
