"use client";

import { ArrowRight, ChartColumn, Clock3, Filter, Inbox, LineChart, RotateCcw, ShoppingBag, ShoppingCart, Sparkles } from "lucide-react";
import Link from "next/link";
import { AgentClock, Donut, HourLines, NamedBars, RevenueBars, Spark } from "@/components/charts/charts";
import { Delta, Empty, Figure, Load, Panel, Tag } from "@/components/shared/bits";
import { SlipCard } from "@/components/slip/slip-card";
import { Button } from "@/components/ui/button";
import { num, usdRound } from "@/lib/format";
import { useHome } from "@/lib/queries";
import type { Home } from "@/lib/types";

export function HomePage() {
  const home = useHome();
  return <Load q={home} rows={4}>{(h) => <Page h={h} />}</Load>;
}

function Page({ h }: { h: Home }) {
  const b = h.briefing;
  const quiet = h.orders === 0 && h.waiting === 0;
  return (
    <>
      {quiet && <Empty className="mb-4 bg-sheet" title="Your store is empty" action={<Button nativeButton={false} render={<Link href="/app/products" />}>Add products</Button>}>Import your products to give the agents something to watch.</Empty>}
      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.05fr)_minmax(0,0.9fr)]">
        <div className="grid gap-3">
          <Briefing b={b} />
          <Panel
            title="Waiting for you"
            icon={Inbox}
            action={h.waiting > 0 && <Button variant="ghost" className="-my-0.5 -mr-2" nativeButton={false} render={<Link href="/app/approvals" />}>See all {num(h.waiting)}<ArrowRight /></Button>}
          >
            {h.slips.length ? <div className="grid gap-2.5">{h.slips.map((s) => <SlipCard key={s.id} slip={s} />)}</div> : <Empty title="All signed">New slips land here as the agents find them.</Empty>}
          </Panel>
        </div>
        <div className="grid gap-3 xl:col-span-2 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)]">
          <Panel title="Agent day" icon={Clock3} note="Work of the last 24 hours. Yesterday is pale.">
            <div className="px-5 pt-2"><AgentClock work={h.work} /></div>
          </Panel>
          <div className="grid content-start gap-3">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
              <Figure icon={ShoppingCart} label="Orders this week" value={num(h.orders)} href="/app/orders" chart={<Spark values={h.revenue_daily.slice(-14)} className="max-xl:hidden" />}><Delta value={h.orders_change} note="on last week" /></Figure>
              <Figure icon={ShoppingBag} tone="ink" label="Visits that buy" value={h.conversion === null ? "None yet" : `${h.conversion.toFixed(1)}%`} href="/app/insights">{usdRound(h.average_cents)} on an average order</Figure>
            </div>
            <Panel title="Today against yesterday" icon={LineChart} className="max-md:col-span-full"><HourLines hours={h.hours} /></Panel>
          </div>
          <Funnel f={h.funnel} />
          <Panel title="Why people want money back" icon={RotateCcw} note="Last 30 days" className="flex flex-col">
            {h.reasons.length ? <div className="my-auto"><Donut center="requests" items={h.reasons.map((r) => ({ name: r.reason, value: r.n, note: usdRound(r.cents) }))} /></div> : <p className="text-sm text-soft">No refund requests this month.</p>}
          </Panel>
          <Panel title="Sales each day" icon={ChartColumn} note="Last 28 days, this week in green" className="xl:col-span-2"><RevenueBars daily={h.revenue_daily} className="h-52" /></Panel>
        </div>
      </div>
    </>
  );
}

/** The black card at the top: how the week is going, in one look. */
function Briefing({ b }: { b: Home["briefing"] }) {
  const reached = Math.round((b.revenue_cents / b.goal_cents) * 100);
  const facts: [string, string][] = [[num(b.handled), "tasks done"], [`${num(Math.round(b.minutes_saved / 60))} h`, "of work saved"], [b.alone_percent === null ? "0%" : `${b.alone_percent}%`, "signed by limits"]];
  return (
    <section aria-label="This week" className="rounded-xl p-5 night">
      <h1 className="text-lg leading-6.5 font-medium text-balance">{b.headline}</h1>
      <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="numeral text-[2.75rem] leading-none">{usdRound(b.revenue_cents)}</span><Delta value={b.revenue_change} /></p>
      <p className="mt-2 text-sm text-white/75">Sales of the last 7 days. The next 7 should bring {usdRound(b.forecast.low_cents)} to {usdRound(b.forecast.high_cents)}.</p>
      <div className="mt-5 flex justify-between text-sm"><span>Weekly goal {usdRound(b.goal_cents)}</span><span className="figure">{reached}%</span></div>
      <div role="progressbar" aria-label="Weekly goal" aria-valuenow={Math.min(100, reached)} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 rounded-full bg-white/20"><div className="h-full rounded-full bg-[#3fdc87]" style={{ width: `${Math.min(100, reached)}%` }} /></div>
      <dl className="mt-5 grid grid-cols-3 divide-x divide-white/15">
        {facts.map(([v, name], i) => <div key={name} className={i ? "pl-4" : undefined}><dt className="sr-only">{name}</dt><dd><span className="numeral block text-2xl leading-7">{v}</span><span aria-hidden className="text-xs text-white/75">{name}</span></dd></div>)}
      </dl>
    </section>
  );
}

const LEAVE = ["", "Most visitors leave before they look at a product.", "Most people look at products but add nothing to the cart.", "Most people fill a cart but never start the checkout.", "Most people start the checkout but don't pay."];

function Funnel({ f }: { f: Home["funnel"] }) {
  const steps: [string, number][] = [["Visits", f.sessions], ["Looked at a product", f.views], ["Added to cart", f.carts], ["Started checkout", f.checkouts], ["Bought", f.orders]];
  const lost = steps.map(([, n], i) => (i && steps[i - 1][1] ? Math.round((1 - n / steps[i - 1][1]) * 100) : 0));
  const worst = Math.max(...lost);
  return (
    <Panel title="From visit to order" icon={Filter} note="Last 7 days">
      <NamedBars
        items={steps.map(([name, n], i) => ({
          name,
          value: n,
          label: num(n),
          note: worst > 0 && lost[i] === worst ? <Tag tone="bad" className="h-5 px-2">Biggest drop, {worst}%</Tag> : f.sessions ? `${((n / f.sessions) * 100).toFixed(n / f.sessions < 0.1 ? 1 : 0)}%` : undefined,
        }))}
      />
      {worst > 0 && <p className="mt-4 flex gap-2.5 rounded-lg bg-muted p-3 text-sm text-soft"><Sparkles className="size-4 shrink-0 translate-y-0.5 text-good" aria-hidden />{LEAVE[lost.indexOf(worst)]} Work on that step first.</p>}
    </Panel>
  );
}
