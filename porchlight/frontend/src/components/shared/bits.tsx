"use client";

import { ArrowLeft, ChevronRight, CircleAlert, type LucideIcon, RotateCw, Search } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useId } from "react";
import { cn } from "cn";
import { HeadTools } from "@/components/shell/head-tools";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Channel } from "@/gen/views";
import { count } from "@/lib/format";
import { useCountUp } from "@/lib/hooks";
import { CHANNELS, type Kind, type Tone } from "@/lib/names";
import { messageOf, type Problem } from "@/lib/problem";

export const TONES: Record<Tone, string> = {
  plain: "bg-well text-soft",
  warn: "bg-warn-soft text-warn-ink",
  bad: "bg-bad-soft text-bad-ink",
  good: "bg-moss-soft text-moss-ink",
  phone: "bg-phone-soft text-[color-mix(in_oklab,var(--phone),var(--ink)_25%)]",
  chat: "bg-chat-soft text-[color-mix(in_oklab,var(--chat),var(--ink)_45%)]",
  email: "bg-email-soft text-[color-mix(in_oklab,var(--email),var(--ink)_35%)]",
  finder: "bg-finder-soft text-[color-mix(in_oklab,var(--finder),var(--ink)_40%)]",
  visitors: "bg-visitors-soft text-[color-mix(in_oklab,var(--visitors),var(--ink)_35%)]",
  reminders: "bg-reminders-soft text-[color-mix(in_oklab,var(--reminders),var(--ink)_25%)]",
};
/** A short state, like "Visit booked". */
export function Tag({ tone = "plain", icon: Icon, className, children }: { tone?: Tone; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>{Icon && <Icon className="size-3" aria-hidden />}{children}</span>;
}
export const ChannelTag = ({ channel }: { channel: Channel }) => <Tag tone={CHANNELS[channel].tone}>{CHANNELS[channel].name}</Tag>;

/** The blocks of a page. Between two of them there is always a space of 4. */
export function Blocks({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-blocks className={cn("grid grid-cols-1 content-start gap-4", className)} {...props} />;
}

export function PageHead({ title, note, action, back, face }: { title: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; back?: { href: string; name: string }; face?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {face}
        <div className="min-w-0">
          {back && <Link href={back.href} className="ring-focus mb-1 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-soft hover:text-ink"><ArrowLeft className="size-4" />{back.name}</Link>}
          <h1 className="display text-[1.625rem] break-words sm:text-[1.875rem]">{title}</h1>
          {note && <p className="mt-1 max-w-[70ch] text-[0.9375rem] text-soft">{note}</p>}
        </div>
      </div>
      <div className="self-start sm:order-3 sm:self-center"><HeadTools /></div>
      {action && <div className="flex w-full flex-wrap items-center gap-2 sm:order-2 sm:w-auto">{action}</div>}
    </header>
  );
}

/** A white card with a title. */
export function Card({ title, note, action, className, children, id, night, flush }: { title?: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; className?: string; children?: React.ReactNode; id?: string; night?: boolean; flush?: boolean }) {
  return (
    <section id={id} className={cn(night ? "night" : "card", "flex min-w-0 flex-col gap-4", !flush && "p-4", className)}>
      {(title || action) && (
        <header className={cn("flex min-h-8 items-center justify-between gap-4", flush && "px-4 pt-4")}>
          <div className="min-w-0">
            {title && <h2 className="text-base leading-tight font-semibold tracking-[-0.01em]">{title}</h2>}
            {note && <p className={cn("mt-0.5 text-sm", night ? "text-pine-soft" : "text-soft")}>{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** A square with an icon, in the colour of its kind. */
export function KindMark({ kind, className, full }: { kind: Pick<Kind, "icon" | "color" | "soft">; className?: string; full?: boolean }) {
  const Icon = kind.icon;
  return <span aria-hidden style={full ? { background: kind.color, color: "#fff" } : { background: kind.soft, color: kind.color }} className={cn("grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-[1.125rem]", className)}><Icon /></span>;
}

/** One number on a tinted card. */
export function Stat({ kind, label, value, show = count, note, href }: { kind: Pick<Kind, "icon" | "color" | "soft">; label: string; value: number; show?: (n: number) => string; note?: React.ReactNode; href?: string }) {
  const at = useCountUp(value);
  const inside = (
    <>
      <span className="flex items-center gap-2.5 text-sm leading-tight font-medium"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-sheet [&_svg]:size-4" style={{ color: kind.color }}><kind.icon /></span>{label}{href && <ChevronRight aria-hidden className="ml-auto hidden size-4 text-soft transition-transform sm:block group-hover:translate-x-0.5" />}</span>
      <span className="mt-3 block"><span aria-hidden className="display figure block text-[1.75rem]">{show(Math.round(at))}</span><span className="sr-only">{show(value)}</span></span>
      {note && <span className="mt-0.5 block text-sm text-soft">{note}</span>}
    </>
  );
  const look = "group block min-w-0 rounded-2xl p-4";
  return href ? <Link href={href} style={{ background: kind.soft }} className={cn(look, "ring-focus")}>{inside}</Link> : <div style={{ background: kind.soft }} className={look}>{inside}</div>;
}

export function Empty({ title, children, action, icon: Icon, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: LucideIcon; className?: string }) {
  return (
    <div className={cn("grid flex-1 content-center justify-items-center gap-1 rounded-xl bg-panel p-4 py-8 text-center", className)}>
      {Icon && <Icon aria-hidden className="mb-1 size-5 text-moss" />}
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
    <div role="alert" className="card grid justify-items-center gap-2 p-4 py-10 text-center">
      <CircleAlert className="size-6 text-bad-ink" aria-hidden />
      <p className="font-medium">{status === 403 ? "Only the owner can see this" : gone ? "Nothing here" : "This didn’t load"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{messageOf(error)}</p>
      {gone ? home && <Button variant="outline" className="mt-2" nativeButton={false} render={<Link href="/app" />}>Go to the first page</Button> : retry && <Button variant="outline" className="mt-2" onClick={retry}><RotateCw />Try again</Button>}
    </div>
  );
}

export function Loading({ rows = 3, className, height = "h-28" }: { rows?: number; className?: string; height?: string }) {
  return (
    <div role="status" className={cn("grid gap-4", className)}>
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={cn("rounded-2xl", height)} />)}
    </div>
  );
}

/** Shows the loading and error states of a query, then the page. New numbers replace old ones without a flash. */
export function Load<T>({ q, rows, height, className, children }: { q: { data?: T; error?: unknown; refetch: () => unknown }; rows?: number; height?: string; className?: string; children: (data: T) => React.ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />;
  return <Loading rows={rows} height={height} className={className} />;
}

export function SearchField({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 z-[1] size-4 -translate-y-1/2 text-soft" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 bg-sheet pl-9 dark:bg-sheet" />
    </div>
  );
}

/** A row of choices where one is picked. The dark pill slides to it. */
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
    <div role="radiogroup" aria-label={label} onKeyDown={move} className={cn("flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl bg-well p-0.5 [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)} className={cn("relative inline-flex h-8 shrink-0 items-center rounded-[0.625rem] px-3 text-[0.8125rem] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset", value === o.value ? "text-ink" : "text-soft hover:text-ink")}>
          {value === o.value && <motion.span layoutId={id} transition={{ type: "spring", stiffness: 480, damping: 38 }} className="absolute inset-0 rounded-[0.625rem] bg-sheet shadow-sm dark:bg-white/14" />}
          <span className="relative inline-flex items-center gap-1.5">{o.label}{o.count !== undefined && <span className="figure font-normal text-soft">{count(o.count)}</span>}</span>
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages of this list" className="flex items-center justify-between gap-4 text-sm text-soft">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>Back</Button>
      <span className="figure">Page {page} of {pages}</span>
      <Button variant="outline" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0">
      <dt className="shrink-0 text-soft">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}
/** A small light: green when something works. */
export const Dot = ({ on, className }: { on: boolean; className?: string }) => <span aria-hidden className={cn("size-2 shrink-0 rounded-full", on ? "bg-moss" : "bg-quiet", className)} />;
/** The number of things that wait. */
export const Badge = ({ n, className }: { n: number; className?: string }) => (n ? <span className={cn("figure grid h-5 min-w-5 place-items-center rounded-md bg-warn-soft px-1 text-xs font-semibold text-warn-ink", className)}>{n > 99 ? "99+" : n}</span> : null);
/** A link that opens a list. */
export const Open = ({ href, children }: { href: string; children: React.ReactNode }) => <Button variant="soft" size="sm" nativeButton={false} render={<Link href={href} />}>{children}<ChevronRight /></Button>;
