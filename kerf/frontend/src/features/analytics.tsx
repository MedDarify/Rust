"use client";

import { Boxes, CircleGauge, CircleSlash, Clock3, Coins, FileText, Hammer, HandCoins, Handshake, PackageCheck, Siren, Timer, TriangleAlert, Truck, Users } from "lucide-react";
import { CountBars, LoadBars, NameBars, OeeLines, OutputBars, PairBars, pointTitle, StockAreas, stepOf, TrendArea } from "@/components/charts/charts";
import { ChartPanel } from "@/components/charts/parts";
import { Change, Choices, Figure, Figures, Load, PageHead } from "@/components/shared/bits";
import { Count, Rise } from "@/components/shared/pieces";
import { change, count, plural, share, usd, usdShort } from "@/lib/format";
import { useParam } from "@/lib/hooks";
import { named, QUOTES } from "@/lib/names";
import type { Analytics as Data } from "@/lib/types";
import { api } from "@/store/api";

const SPANS = { "7": "7 days", "30": "30 days", "90": "90 days", "365": "A year" } as const;
type Span = keyof typeof SPANS;
const oneDigit = (n: number) => n.toFixed(1);
const points = (now: number, before: number) => (before ? Math.round((now - before) * 1000) / 10 : null);
const round = (cents: number) => usd(Math.round(cents / 100) * 100);
const hours = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} h`;

/** All figures of the shop for one stretch of time, next to the same stretch before it. */
export function Analytics() {
  const [span, setSpan] = useParam<Span>("days", "30", Object.keys(SPANS) as Span[]);
  const q = api.useAnalyticsQuery(Number(span));
  return (
    <>
      <PageHead title="Analytics" note={`Compared with the ${span === "365" ? "year" : SPANS[span]} before. Every chart can show its numbers as a table.`}><Choices label="Time" value={span} onChange={setSpan} options={(Object.keys(SPANS) as Span[]).map((value) => ({ value, label: SPANS[value] }))} /></PageHead>
      <Load q={q} rows={3}>{(d) => <Charts key={span} d={d} stale={q.currentData === undefined} />}</Load>
    </>
  );
}

function Charts({ d: { production: p, supply, sales, missing }, stale }: { d: Data; stale: boolean }) {
  const title = (labels: string[]) => {
    const step = stepOf(labels);
    return (l: string) => pointTitle(l, step);
  };
  const oee = p?.oee.filter((x) => x.oee > 0) ?? [];
  const day = title(oee.map((x) => x.day));
  const made = title(p?.output.map((x) => x.label) ?? []);
  // The first weeks of a year can lie before the first order.
  const shipped = sales?.revenue.slice(Math.max(0, sales.revenue.findIndex((r) => r.value > 0))) ?? [];
  const when = title(shipped.map((x) => x.label));
  const shelf = title(supply?.value.map((x) => x.label) ?? []);
  const bars = (rows: { label: string; value: number }[], text: (n: number) => string) => rows.map((r) => ({ name: r.label, value: r.value, text: text(r.value) }));
  return (
    <div className={stale ? "opacity-60 transition-opacity" : "transition-opacity"}>
      {missing.length > 0 && <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink"><TriangleAlert className="size-4 shrink-0" aria-hidden />The {missing.join(" and ")} service does not answer right now, so its charts are missing.</p>}
      <Figures className="lg:grid-cols-4 xl:grid-cols-4">
        {sales && <Figure icon={HandCoins} label="Shipped" value={<Count value={sales.revenueNow} format={usdShort} />}><Change value={change(sales.revenueNow, sales.revenueBefore)} /> {sales.revenueBefore ? `from ${usdShort(sales.revenueBefore)}` : "no time before to compare"}</Figure>}
        {p && <Figure icon={CircleGauge} label="OEE" value={share(p.oeeNow, 1)}><Change value={points(p.oeeNow, p.oeeBefore)} unit=" points" /> {p.oeeBefore ? `from ${share(p.oeeBefore, 1)}` : ""}</Figure>}
        {p && <Figure icon={Timer} label="Finished on time" value={share(p.onTime, 1)}><Change value={points(p.onTime, p.onTimeBefore)} unit=" points" /> {p.onTimeBefore ? `from ${share(p.onTimeBefore, 1)}` : ""}</Figure>}
        {p && <Figure icon={Clock3} label="From plan to done" value={`${oneDigit(p.leadDays)} days`}><Change value={p.leadDaysBefore ? Math.round((p.leadDays - p.leadDaysBefore) * 10) / 10 : null} unit=" days" good="down" /> {p.leadDaysBefore ? `from ${oneDigit(p.leadDaysBefore)}` : ""}</Figure>}
        {p && <Figure icon={CircleSlash} label="Scrap" value={share(p.scrapRate, 2)}><Change value={points(p.scrapRate, p.scrapRateBefore)} unit=" points" good="down" /> {p.scrapRateBefore ? `from ${share(p.scrapRateBefore, 2)}` : ""}</Figure>}
        {sales && <Figure icon={Handshake} label="Quotes won" value={share(sales.winRate)}><Change value={points(sales.winRate, sales.winRateBefore)} unit=" points" /> {sales.winRateBefore ? `from ${share(sales.winRateBefore)}` : ""}</Figure>}
        {supply && <Figure icon={Boxes} label="On the shelves" value={usdShort(supply.valueNow)}><Change value={change(supply.valueNow, supply.valueBefore)} good="down" /> {supply.valueBefore ? `from ${usdShort(supply.valueBefore)}` : ""}</Figure>}
        {supply && <Figure icon={Coins} label="Stock turns" value={oneDigit(supply.turns)}>times a year at this pace</Figure>}
      </Figures>
      <Rise className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-12">
        {sales && <ChartPanel icon={HandCoins} title="Shipped" note="The value of orders on the day they left" className="lg:col-span-7" numbers={{ head: ["When", "Shipped"], rows: shipped.map((r) => [when(r.label), usd(r.value)]) }}><TrendArea points={shipped} name="Shipped value" className="h-[19rem]" table={false} /></ChartPanel>}
        {sales && <ChartPanel icon={Users} title="Best customers" className="lg:col-span-5" numbers={{ head: ["Customer", "Shipped"], rows: sales.customers.map((r) => [r.label, usd(r.value)]) }}><NameBars rows={bars(sales.customers.slice(0, 7), usdShort)} /></ChartPanel>}
        {p && <ChartPanel icon={CircleGauge} title="What OEE is made of" note="Time the machines could run, how fast they ran, and how much of it was good" className="lg:col-span-7" numbers={{ head: ["When", "Availability", "Performance", "Quality", "OEE"], rows: oee.map((x) => [day(x.day), share(x.availability, 1), share(x.performance, 1), share(x.quality, 1), share(x.oee, 1)]) }}><OeeLines days={p.oee} className="h-64" /></ChartPanel>}
        {p && <ChartPanel icon={Siren} title="Why machines stopped" className="lg:col-span-5" numbers={{ head: ["Reason", "Hours"], rows: p.downtime.map((r) => [r.label, hours(r.value)]) }}><NameBars color="var(--c3)" rows={bars(p.downtime.slice(0, 7), hours)} /></ChartPanel>}
        {p && <ChartPanel icon={PackageCheck} title="Parts made" className="lg:col-span-7" numbers={{ head: ["When", "Good parts", "Scrap"], rows: p.output.map((x) => [made(x.label), count(x.good), count(x.scrap)]) }}><OutputBars days={p.output} /></ChartPanel>}
        {p && <ChartPanel icon={CircleSlash} title="What was wrong with parts" note="Quality reports by cause" className="lg:col-span-5" numbers={{ head: ["Cause", "Reports"], rows: p.defects.map((r) => [r.label, r.value]) }}>{p.defects.length ? <NameBars color="var(--c4)" rows={bars(p.defects, (n) => plural(n, "report"))} /> : <p className="text-sm text-soft">No report in this time.</p>}</ChartPanel>}
        {p && <ChartPanel icon={Clock3} title="Where machine time went" note="The number is the part of the time they made parts" className="lg:col-span-7" numbers={{ head: ["Machine", "Making parts", "Waiting", "Stopped", "OEE"], rows: p.centers.map((c) => [c.name, hours(c.running), hours(c.idle), hours(c.down), share(c.oee, 1)]) }}><LoadBars centers={p.centers} /></ChartPanel>}
        {p && <ChartPanel icon={Hammer} title="Cost of one piece" note="Finished work orders" className="lg:col-span-5" numbers={{ head: ["Product", "Estimate", "Real"], rows: p.products.map((x) => [x.name, usd(x.estimate), usd(x.actual)]) }}>{p.products.length ? <PairBars rows={p.products} x="name" xText={(n) => n} names={["Estimate", "Real"]} keys={["estimate", "actual"]} format={round} className="h-[23rem] [&_.recharts-xAxis_text]:text-[0.625rem]" /> : <p className="text-sm text-soft">Nothing was finished in this time.</p>}</ChartPanel>}
        {supply && <ChartPanel icon={Boxes} title="Value on the shelves" className="lg:col-span-7" numbers={{ head: ["When", "Raw material", "Bought parts", "Consumables", "Finished goods"], rows: supply.value.map((v) => [shelf(v.label), round(v.raw), round(v.part), round(v.consumable), round(v.finished)]) }}><StockAreas days={supply.value} /></ChartPanel>}
        {supply && <ChartPanel icon={Truck} title="Suppliers" note="The bar is what was bought, the text says how well they kept their word" className="lg:col-span-5" numbers={{ head: ["Supplier", "Bought", "On time", "Days to deliver"], rows: supply.suppliers.map((s) => [s.name, round(s.spend), share(s.onTime), oneDigit(s.leadDays)]) }}><NameBars color="var(--c2)" rows={supply.suppliers.map((s) => ({ name: s.name, value: s.spend, text: usdShort(s.spend), note: `${share(s.onTime)} on time` }))} /></ChartPanel>}
        {sales && <ChartPanel icon={FileText} title="Quotes" note="By how they ended" className="lg:col-span-4" numbers={{ head: ["State", "Quotes"], rows: sales.quotes.map((r) => [named(QUOTES, r.label).name, r.value]) }}><CountBars points={sales.quotes} one="quote" name={(l) => named(QUOTES, l).name} colors={{ WON: "var(--c1)", LOST: "var(--bad)", SENT: "var(--c2)", DRAFT: "var(--quiet)", EXPIRED: "var(--quiet)" }} /></ChartPanel>}
        {sales && <ChartPanel icon={HandCoins} title="Money we wait for" note="Open invoices by how late they are" className="lg:col-span-4" numbers={{ head: ["Age", "Open"], rows: sales.ageing.map((r) => [r.label, usd(r.value)]) }}><NameBars rows={sales.ageing.map((r, i) => ({ name: r.label, value: r.value, text: usdShort(r.value), color: ["var(--c1)", "var(--warn)", "var(--c3)", "var(--bad)"][i] }))} /></ChartPanel>}
        {sales && <ChartPanel icon={PackageCheck} title="Best products" className="lg:col-span-4" numbers={{ head: ["Product", "Shipped"], rows: sales.products.map((r) => [r.label, usd(r.value)]) }}><NameBars color="var(--c2)" rows={bars(sales.products.slice(0, 6), usdShort)} /></ChartPanel>}
      </Rise>
    </div>
  );
}
