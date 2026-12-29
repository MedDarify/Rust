"use client";

import { ArrowRight, Boxes, CircleGauge, Factory, Hammer, PieChart as PieIcon, Timer, TrendingUp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { VanishInput } from "@/components/aceternity/vanish-input";
import { CostMix, Gauge, OeeRings, PairBars, TrendArea } from "@/components/charts/charts";
import { Change, Load, Panel, StateTag, Tag } from "@/components/shared/bits";
import { Count, Progress, Ring, Rise } from "@/components/shared/pieces";
import { useIdeas } from "@/components/shell/ask-panel";
import { Button } from "@/components/ui/button";
import { amount, change, count, firstName, plural, usdShort } from "@/lib/format";
import { useCan, useNow } from "@/lib/hooks";
import { agentOf, MACHINES } from "@/lib/names";
import { dayShort, day as dayText, minuteOf } from "@/lib/time";
import type { Home as HomeData, WorkCenter } from "@/lib/types";
import { showAsk, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { SuggestionCard } from "./suggestion";

export function Home() {
  const home = api.useHomeQuery(undefined, POLL);
  const can = useCan();
  // Keeps the machines on this page in step with the shop.
  api.useLiveQuery(undefined, { skip: !can("floor") });
  return <Load q={home} rows={4}>{(d) => <Board d={d} />}</Load>;
}

const NAMES: Record<string, string> = { production: "Production", floor: "The shop floor", supply: "Inventory", sales: "Sales", agents: "The agents" };

function Board({ d }: { d: HomeData }) {
  const can = useCan();
  const { production: p, floor, supply, sales } = d;
  const centers = floor?.centers ?? [];
  const cards = [...(d.agents?.suggestions ?? [])].sort((a, b) => Number(can(agentOf(b.agent).area, "edit")) - Number(can(agentOf(a.agent).area, "edit")));
  // One card of each agent, so three cards tell three different things.
  const first = cards.filter((s, i) => cards.findIndex((x) => x.agent === s.agent) === i).slice(0, 3);
  const starts = p?.started.slice(-7).map((s, i) => ({ label: s.label, started: s.value, finished: p.finished.slice(-7)[i]?.value ?? 0 })) ?? [];
  const low = supply && (
            <Panel icon={Boxes} title="Running low" note={`${usdShort(supply.value)} on the shelves`} className={sales ? "min-w-0 lg:col-span-12" : "md:col-span-6 xl:col-span-4"} action={<Button variant="ghost" nativeButton={false} render={<Link href="/app/inventory?level=LOW" />}>All<ArrowRight /></Button>}>
              {supply.shortest.length ? (
                <ul className={cn("grid gap-x-8 sm:grid-cols-2", sales && "xl:grid-cols-3")}>
                  {supply.shortest.map((i) => (
                    <li key={i.id} className="relative border-b py-2.5 text-sm">
                      <p className="flex justify-between gap-3"><Link href={`/app/inventory/${i.id}`} className="min-w-0 truncate rounded-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{i.name}</Link><span className="figure shrink-0 text-soft">{i.daysLeft == null ? "no use lately" : plural(i.daysLeft, "day")}</span></p>
                      <Progress className="mt-2" tone="warn" value={(i.onHand - i.reserved) / Math.max(1, i.reorderAt)} />
                      <p className="mt-1.5 text-xs text-soft">{amount(i.onHand - i.reserved, i.unit)} free, order again at {amount(i.reorderAt, i.unit)}{i.onOrder ? `, ${amount(i.onOrder, i.unit)} on the way` : ""}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-soft">Every shelf holds enough.</p>}
            </Panel>
          );
  return (
    <div className="grid gap-3 sm:gap-4">
      {d.missing.length > 0 && <p role="status" className="flex items-center gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink"><TriangleAlert className="size-4 shrink-0" aria-hidden />{d.missing.map((m) => NAMES[m] ?? m).join(" and ")} {d.missing.length === 1 ? "does" : "do"} not answer right now. The rest of this page is up to date.</p>}
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-12">
        <Rise className={cn("min-w-0", first.length ? "xl:col-span-4" : "xl:col-span-12")}><Brief d={d} /></Rise>
        {first.length > 0 && (
          <div className="grid min-w-0 gap-3 sm:gap-4 max-sm:-mx-3 max-sm:flex max-sm:snap-x max-sm:overflow-x-auto max-sm:px-3 max-sm:[scrollbar-width:none] sm:grid-cols-3 xl:col-span-8">
            {first.map((s, i) => <Rise key={s.id} i={i + 1} className="flex min-w-0 max-sm:w-[82%] max-sm:shrink-0 max-sm:snap-center [&>*]:w-full"><SuggestionCard s={s} centers={centers} /></Rise>)}
          </div>
        )}
      </div>
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-12">
        {floor && <div className="min-w-0 lg:col-span-5 xl:col-span-4"><Machines centers={centers} /></div>}
        <div className={cn("grid min-w-0 gap-3 sm:gap-4 md:grid-cols-6", floor ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12")}>
          {sales && (
            <Panel icon={TrendingUp} title="Shipped" className="md:col-span-6 xl:col-span-4" action={can("analytics") && <Button variant="ghost" nativeButton={false} render={<Link href="/app/analytics" />}>Analytics<ArrowRight /></Button>}>
              <p className="flex flex-wrap items-baseline gap-x-3"><span className="numeral text-3xl"><Count value={sales.shippedMonth} format={usdShort} /></span><span className="text-sm text-soft"><Change value={change(sales.shippedMonth, sales.shippedBefore)} /> in 30 days</span></p>
              <TrendArea points={sales.revenue} name="Shipped" className="mt-3 h-52" />
            </Panel>
          )}
          {p?.oee && <Panel icon={CircleGauge} title="OEE" note="All machines, last 24 hours" className="md:col-span-3 xl:col-span-2"><OeeRings oee={p.oee} /></Panel>}
          {p && <Panel icon={Hammer} title="Work orders" note="Last 7 days" className="md:col-span-3 xl:col-span-2"><PairBars rows={starts} x="label" xText={dayShort} names={["Started", "Finished"]} keys={["started", "finished"]} className="h-60" /></Panel>}
          {p?.costMix && p.costMix.total > 0 && <Panel icon={PieIcon} title="Job cost mix" note="Last 30 days" className="md:col-span-3 xl:col-span-2"><CostMix cost={p.costMix} /></Panel>}
          {p && <Panel icon={Timer} title="Finished on time" note="Last 30 days" className="flex flex-col md:col-span-3 xl:col-span-2 [&>:last-child]:my-auto"><Gauge value={p.onTime} label={`${Math.round(p.onTime * 100)}% finished on time`} />{can("production") && <p className="mt-4 text-center text-sm text-soft">{p.lateOrders ? <Link href="/app/production?status=LATE" className="ring-focus rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{plural(p.lateOrders, "open order is", "open orders are")} late</Link> : "No open order is late"}</p>}</Panel>}
          {!sales && low}
        </div>
        {sales && low}
      </div>
    </div>
  );
}

/** The dark card that says how the day stands. */
function Brief({ d }: { d: HomeData }) {
  const { data: me } = api.useMeQuery();
  const can = useCan();
  const now = useNow();
  const ideas = useIdeas();
  const dispatch = useStoreDispatch();
  const hour = now ? minuteOf(now) / 60 : 9;
  const hello = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const { production: p } = d;
  const decide = d.agents?.suggestions.filter((s) => can(agentOf(s.agent).area, "edit")).length;
  const lines = p ? [
    `${p.running} of ${plural(p.centers, "machine")} are making parts${p.down ? ` and ${p.down === 1 ? "one stands" : `${p.down} stand`} still` : ""}.`,
    p.lateOrders ? `${plural(p.lateOrders, "work order is", "work orders are")} late.` : "Every open work order is on time.",
    d.sales?.readyOrders ? `${plural(d.sales.readyOrders, "customer order is", "customer orders are")} ready to ship.` : "",
  ] : [];
  const figures: [string, React.ReactNode][] = [];
  if (p) figures.push(["Parts today", <Count key="p" value={p.partsToday} format={whole} />]);
  if (decide !== undefined) figures.push(["To decide", <Count key="d" value={decide} format={whole} />]);
  if (d.sales) figures.push(["On order", usdShort(d.sales.backlog)]);
  else if (p) figures.push(["Open orders", count(p.openOrders)]);
  return (
    <section className="deep flex h-full min-h-72 flex-col rounded-xl p-5 sm:rounded-2xl sm:p-6">
      <p className="text-sm text-white/75">{now ? dayText(now) : " "}</p>
      <h1 className="wide mt-6 text-[1.75rem] leading-9 font-semibold">{hello}, {firstName(me?.user.name ?? "")}.</h1>
      <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-white/75">{lines.filter(Boolean).join(" ")}</p>
      <dl className="mt-auto flex flex-wrap gap-x-8 gap-y-3 pt-6">{figures.map(([name, value]) => <div key={name}><dd className="numeral text-2xl">{value}</dd><dt className="text-xs text-white/65">{name}</dt></div>)}</dl>
      {can("agents") && <div className="mt-5 [&_*]:border-white/10 [&_.text-soft]:text-white/65 [&_form]:bg-white/12"><VanishInput label="Ask about jobs, stock or cash" placeholders={ideas} onSend={(q) => dispatch(showAsk(q))} /></div>}
    </section>
  );
}
const whole = (n: number) => count(Math.round(n));

function Machines({ centers }: { centers: WorkCenter[] }) {
  const n = (state: string) => centers.filter((c) => c.state === state).length;
  const order = ["DOWN", "RUNNING", "SETUP", "IDLE"];
  const rows = [...centers].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return (
    <Panel icon={Factory} title="Shop floor" action={<Button variant="ghost" nativeButton={false} render={<Link href="/app/production/floor" />}>In 3D<ArrowRight /></Button>}>
      <p className="mb-2 flex flex-wrap gap-1.5">{order.map((s) => n(s) > 0 && <Tag key={s} tone={MACHINES[s].tone}>{n(s)} {MACHINES[s].name.toLowerCase()}</Tag>)}</p>
      <ul>
        {rows.map((c) => (
          <li key={c.id} className="relative flex items-center gap-3 border-b py-2.5 text-sm last:border-0 last:pb-0">
            <Ring value={c.job ? (c.job.good + c.job.scrap) / c.job.qty : 0} color={MACHINES[c.state]?.color}>{c.job ? Math.round(((c.job.good + c.job.scrap) / c.job.qty) * 100) : ""}</Ring>
            <div className="min-w-0 flex-1">
              <Link href={`/app/work-centers/${c.id}`} className="block truncate rounded-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{c.name}</Link>
              <p className="truncate text-xs text-soft">{c.state === "DOWN" ? c.stateNote || "No reason given" : c.job ? `${c.job.number}, ${c.job.itemName}` : "Free for the next job"}</p>
            </div>
            <StateTag of={MACHINES} value={c.state} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
