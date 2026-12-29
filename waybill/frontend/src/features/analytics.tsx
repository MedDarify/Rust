"use client";

import { CircleAlert, CircleCheck, Lightbulb, Printer } from "lucide-react";
import Link from "next/link";
import { ByAgent } from "@/components/agents/parts";
import { MoneyBars, OnTimeLine, RankBars, WeekHeat } from "@/components/charts/charts";
import { Brand, Change, Choices, Empty, Figure, Figures, Filter, Load, Panel } from "@/components/shared/bits";
import { Progress } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { change, count, madShort, plural, points, share } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { insights } from "@/lib/insights";
import type { Analytics as Numbers, Customer, Lane } from "@/lib/types";
import { api } from "@/store/api";

const SPANS = ["7", "14", "30"] as const;
export function Analytics() {
  const [days, setDays] = useParam<(typeof SPANS)[number]>("days", "30", SPANS);
  const [customer, setCustomer] = useParam("customer", "");
  const { data: all } = api.useCustomersQuery({ size: 200 });
  const q = api.useAnalyticsQuery({ days: Number(days), ...(customer && { customer }) });
  return (
    <Page crumbs={[{ name: "Agents and numbers" }, { name: "Analytics" }]} title="Analytics" note="All numbers count delivered loads. The small chips compare with the same time before." actions={<Button variant="outline" onClick={() => window.print()}><Printer />Print</Button>}>
      <div data-no-print className="mb-6 flex flex-wrap items-center gap-2">
        <Choices label="How far back" value={days} onChange={setDays} options={SPANS.map((d) => ({ value: d, label: `${d} days` }))} />
        <Filter label="Customer" value={customer} onChange={setCustomer} all="All customers" options={(all?.customers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      <Load q={q} rows={4}>
        {(a) => a.loadsAll ? <Report a={a} one={!!customer} /> : <Empty title="No deliveries in this time">Pick more days or another customer.</Empty>}
      </Load>
    </Page>
  );
}

function Report({ a, one }: { a: Numbers; one: boolean }) {
  const found = insights(a);
  return (
    <>
      <Figures className="xl:gap-x-4 [&>*+*]:xl:pl-4">
        <Figure label="On time" value={share(a.onTimeAll, 1)} chip={<Change value={points(a.onTimeAll, a.onTimeBefore)} unit=" pt" />} />
        <Figure label="Delivered" value={count(a.loadsAll)} chip={<Change value={change(a.loadsAll, a.loadsBefore)} />} />
        <Figure label="Earned" value={madShort(a.revenue).replace(" MAD", "")} chip={<Change value={change(a.revenue, a.revenueBefore)} />}>MAD</Figure>
        <Figure label="Cost of a km" value={a.costKm.toFixed(2)} chip={<Change value={change(a.costKm, a.costKmBefore)} good="down" />}>MAD, with fuel, tolls, wear and wages</Figure>
        <Figure label="Driven empty" value={share(a.empty, 1)} chip={<Change value={points(a.empty, a.emptyBefore)} unit=" pt" good="down" />}>of all kilometres</Figure>
        <Figure label="CO2" value={count(a.co2)} chip={<Change value={change(a.co2, a.co2Before)} good="down" />}>tons, from the diesel used</Figure>
      </Figures>
      <div className="grid gap-4 xl:grid-cols-3">
        <OnTimeLine days={a.onTime} className="xl:col-span-2" note="Share of the loads that arrived inside their window" />
        {found.length > 0 ? (
          <Panel tone="agent" title={<ByAgent agent="ANALYST">What stands out</ByAgent>}>
            <ul className="grid gap-2">{found.map((f) => { const Icon = f.tone === "good" ? CircleCheck : f.tone === "bad" ? CircleAlert : Lightbulb; return <li key={f.text} className="flex gap-2.5 rounded-xl bg-sheet p-3 text-[0.8125rem] leading-snug"><Icon aria-hidden className={f.tone === "good" ? "mt-px size-4 shrink-0 text-good" : f.tone === "bad" ? "mt-px size-4 shrink-0 text-bad-ink" : "mt-px size-4 shrink-0 text-brand-ink"} />{f.text}</li>; })}</ul>
          </Panel>
        ) : a.lateWhy.length > 0 && <RankBars items={a.lateWhy} title="Why loads came late" />}
        <MoneyBars days={a.money} className="xl:col-span-2" />
        {found.length > 0 && a.lateWhy.length > 0 && <RankBars items={a.lateWhy} title="Why loads came late" note={plural(a.lateWhy.reduce((n, t) => n + t.count, 0), "late load")} />}
        <WeekHeat hours={a.hours} className="xl:col-span-2" />
        {!one && <Customers rows={a.customers} />}
        <Lanes rows={a.lanes} className={one ? "xl:col-span-1" : "xl:col-span-3"} wide={!one} />
      </div>
    </>
  );
}

function Lanes({ rows, className, wide }: { rows: Lane[]; className?: string; wide: boolean }) {
  return (
    <Panel title="Main lanes" className={className}>
      <div className="overflow-x-auto rounded-xl bg-sheet">
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">The lanes with the most loads</caption>
          <thead className="text-left text-xs text-soft"><tr><th scope="col" className="px-3.5 py-2.5 font-medium">Lane</th><th scope="col" className="px-3.5 py-2.5 text-right font-medium">Loads</th>{wide && <th scope="col" className="w-2/5 px-3.5 py-2.5 font-medium max-md:hidden"><span className="sr-only">On time as a bar</span></th>}<th scope="col" className="px-3.5 py-2.5 text-right font-medium">On time</th>{wide && <th scope="col" className="px-3.5 py-2.5 text-right font-medium">MAD a km</th>}</tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={`${l.from} ${l.to}`} className="border-t">
                <th scope="row" className="px-3.5 py-2.5 text-left font-medium">{l.from} to {l.to}</th>
                <td className="figure px-3.5 py-2.5 text-right">{count(l.count)}</td>
                {wide && <td className="px-3.5 py-2.5 max-md:hidden"><Progress value={l.onTime} tone={l.onTime < 0.9 ? "bad" : l.onTime < 0.95 ? "warn" : "brand"} /></td>}
                <td className="figure px-3.5 py-2.5 text-right">{share(l.onTime, 1)}</td>
                {wide && <td className="figure px-3.5 py-2.5 text-right">{l.rate.toFixed(2)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Customers({ rows }: { rows: Customer[] }) {
  return (
    <Panel title="Best customers" note="By what they brought in">
      <ul className="grid gap-1.5">
        {rows.slice(0, 6).map((c) => (
          <li key={c.id} className="relative flex items-center gap-2.5 rounded-xl bg-sheet p-2.5 text-[0.8125rem] hover:bg-muted">
            <Brand name={c.name} color={c.color} />
            <span className="min-w-0 flex-1 leading-snug"><Link href={`/app/customers/${c.id}`} className="ring-focus block truncate rounded-sm font-medium after:absolute after:inset-0">{c.name}</Link><span className="block truncate text-xs text-soft">{plural(c.delivered, "load")}, {share(c.onTime)} on time</span></span>
            <span className="figure text-right font-medium">{madShort(c.revenue)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
