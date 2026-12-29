"use client";

import { CircleDollarSign, ShoppingCart, Target, TrendingUp } from "lucide-react";
import { Bridge, MarginMap, NamedBars, RevenueBars } from "@/components/charts/charts";
import { AgentMark, Delta, Figure, Figures, Panel } from "@/components/shared/bits";
import { num, usdRound } from "@/lib/format";
import type { Report } from "@/lib/types";
import { feeOf } from "./channels";

/** The weekly report. Used in the app and on the shared page. */
export function ReportView({ r }: { r: Report }) {
  const goal = Math.round((r.now_cents / Math.max(1, r.forecast.goal_cents)) * 100);
  return (
    <div className="grid gap-3">
      <Figures>
          <Figure icon={CircleDollarSign} tone="ink" label="Sales this week" value={usdRound(r.now_cents)}><Delta value={r.change} note="on the week before" /></Figure>
          <Figure icon={ShoppingCart} tone="brand" label="Orders" value={num(r.channels.reduce((s, c) => s + c.orders, 0))} />
          <Figure icon={Target} tone="warn" label="Weekly goal" value={`${goal}%`}>of {usdRound(r.forecast.goal_cents)}</Figure>
          <Figure icon={TrendingUp} tone="plain" label="Next 7 days, likely" value={usdRound(r.forecast.cents)}>{usdRound(r.forecast.low_cents)} to {usdRound(r.forecast.high_cents)}</Figure>
        </Figures>
      {r.findings.length > 0 && (
        <section aria-label="What stands out" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {r.findings.map((f) => <div key={f.title} className="flex gap-3 rounded-xl bg-sheet p-4 lift"><AgentMark kind={f.agent} className="mt-0.5" /><div><h2 className="leading-snug font-semibold">{f.title}</h2><p className="mt-0.5 text-sm text-soft">{f.body}</p></div></div>)}
        </section>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Panel title="What changed since last week" note="From last week's sales to this week's, channel by channel"><Bridge report={r} /></Panel>
        <Panel title="Sales each day" note="Last 28 days"><RevenueBars daily={r.daily} className="h-60" /></Panel>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Panel title="Channels" note="Last 7 days">
          <NamedBars items={r.channels.map((c) => ({ name: c.name, value: c.now_cents, label: usdRound(c.now_cents), note: `${num(c.orders)} orders, ${feeOf(c.fee_bps)} fee` }))} />
        </Panel>
        <Panel title="Margin and pace" note="Each dot is a product. Right means it sells fast, up means it earns more per sale."><MarginMap products={r.products} /></Panel>
      </div>
    </div>
  );
}
