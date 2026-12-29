"use client";

import { ArrowDown, ArrowUp, Check, Download, GripVertical, ListOrdered, Warehouse } from "lucide-react";
import { Reorder } from "motion/react";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { MapKey, type MapLine, type MapMark, MapView } from "@/components/map/map-view";
import { Card, Choices, Empty, Load, Panel, PersonMark, Tag } from "@/components/shared/bits";
import { FormDialog, otherError } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, km, mad, plural } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { clock, length, plainDay, today } from "@/lib/time";
import type { Loop, LoopFile, LoopPlan, LoopStop } from "@/lib/types";
import { api } from "@/store/api";

export function Routes() {
  const q = api.useLoopsQuery("");
  const [picked, setPicked] = useParam("r", "");
  const loops = q.data?.loops ?? [];
  // Start with the round that has the most to gain.
  const id = loops.some((l) => l.id === picked) ? picked : ([...loops].sort((a, b) => b.savesKm - a.savesKm)[0]?.id ?? "");
  const loop = api.useLoopQuery(id, { skip: !id });
  return <Load q={q}>{() => (loops.length ? loop.currentData ? <Round key={id} file={loop.currentData} loops={loops} onPick={setPicked} /> : <Page crumbs={[{ name: "Operations" }, { name: "Routes" }]} title="Routes"><Load q={loop}>{() => null}</Load></Page> : <Page title="Routes"><Empty title="No round is planned">Town rounds with many stops show up here.</Empty></Page>)}</Load>;
}

const dayName = (d: string) => (d === today() ? "today" : plainDay(d, { weekday: "long" }));
const sameOrder = (a: LoopPlan, b: LoopPlan) => a.stops.every((s, i) => s.id === b.stops[i]?.id);

function Round({ file, loops, onPick }: { file: LoopFile; loops: Loop[]; onPick: (id: string) => void }) {
  const can = useCan();
  const { loop, now, better } = file;
  const gain = !sameOrder(now, better);
  const [plan, setPlan] = useState<"better" | "now">("better");
  const [edit, setEdit] = useState(false);
  const [save, { isLoading }] = api.useSaveOrderMutation();
  const shown = gain && plan === "better" ? better : now;
  const over = now.stops.every((s) => s.done);
  const apply = () => act(save({ id: loop.id, stops: better.stops.map((s) => s.id) }), `${loop.name} has the better order`);
  return (
    <Page
      crumbs={[{ name: "Operations" }, { name: "Routes" }]}
      title="Routes"
      note="Town rounds with many stops, and the order to drive them in."
      actions={<><Button variant="outline" nativeButton={false} render={<a href={`/api/loops/${loop.id}/manifest`} target="_blank" rel="noreferrer" />}><Download />Driver’s list</Button>{gain && can("load") && <Button disabled={isLoading} onClick={apply}><Check />Use the better order</Button>}</>}
    >
      <Choices label="Round" className="mb-4" value={loop.id} onChange={onPick} options={loops.map((l) => ({ value: l.id, label: <>{l.name}<span className="text-xs text-soft">{dayName(l.day)}</span>{l.savesKm > 0 && <span className="figure rounded-full bg-lime px-1.5 text-[0.6875rem] font-medium text-lime-ink">−{count(l.savesKm)} km</span>}</> }))} />
      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Panel title={loop.name} note={`${plural(loop.stops, "stop")}, leaves ${dayName(loop.day)} at ${clock(loop.leaves)}`} action={can("load") && !over && <Button variant="outline" size="sm" onClick={() => setEdit(true)}><ListOrdered />Edit stops</Button>}>
          <p className="mb-3 flex items-center gap-2.5 rounded-xl bg-sheet p-2.5 text-[0.8125rem]"><PersonMark name={loop.driver} className="size-8" /><span className="leading-snug"><span className="block font-medium">{loop.driver}</span><span className="text-xs text-soft">Van {loop.vehicle}</span></span></p>
          <ol className="grid gap-0.5">
            <Depot name={loop.depot.name} at={loop.leaves} />
            {shown.stops.map((s, i) => <StopRow key={s.id} stop={s} n={i + 1} moved={gain && plan === "better" ? s.was - (i + 1) : 0} />)}
            <Depot name={`Back at ${loop.depot.name.split(",")[0]}`} at={shown.backAt} />
          </ol>
        </Panel>
        <LoopMap file={file} plan={shown} compare={gain}>
          {gain ? <Compare file={file} busy={isLoading} may={can("load")} plan={plan} onPlan={setPlan} onApply={apply} onEdit={() => setEdit(true)} /> : (
            <Card className="absolute right-3 bottom-12 w-80 max-w-[calc(100%-1.5rem)] p-4 shadow-lg max-md:static max-md:mt-3 max-md:w-full max-md:max-w-none max-md:shadow-none">
              <h2 className="font-medium">{over ? "This round is done" : "This is the best order we found"}</h2>
              <dl className="mt-2 grid grid-cols-2 gap-3 text-[0.8125rem]">{[["Distance", km(now.km)], ["Time", length(now.minutes)], ["Fuel", mad(now.fuel)], ["Stops in time", `${now.inWindow} of ${now.stops.length}`]].map(([k, v]) => <div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="figure font-medium">{v}</dd></div>)}</dl>
            </Card>
          )}
        </LoopMap>
      </div>
      {edit && <EditStops file={file} onClose={() => setEdit(false)} />}
    </Page>
  );
}

const Depot = ({ name, at }: { name: string; at: string }) => <li className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-[0.8125rem]"><span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-lg bg-ink text-sheet"><Warehouse className="size-3.5" /></span><span className="min-w-0 flex-1 truncate text-soft">{name}</span><span className="figure text-soft">{clock(at)}</span></li>;
function StopRow({ stop: s, n, moved }: { stop: LoopStop; n: number; moved: number }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-sheet px-2.5 py-2 text-[0.8125rem]">
      <span className={cn("figure grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium", moved ? "bg-brand text-white" : "bg-ink text-sheet")}>{n}</span>
      <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{s.customer}</span><span className="block truncate text-xs text-soft">{s.address}, {s.from} to {s.to}{moved !== 0 && <span className="text-brand-ink">, was {s.was}</span>}</span></span>
      <span className="figure text-right leading-snug"><span className="block font-medium">{clock(s.arrives)}</span>{s.late > 0 ? <span className="text-xs text-bad-ink">{length(s.late)} late</span> : s.wait > 0 ? <span className="text-xs text-warn-ink">waits {length(s.wait)}</span> : null}</span>
    </li>
  );
}

function LoopMap({ file, plan, compare, children }: { file: LoopFile; plan: LoopPlan; compare: boolean; children: React.ReactNode }) {
  const view = useMemo(() => {
    const lines: MapLine[] = compare ? [{ id: "now", kind: plan === file.now ? "better" : "before", points: file.now.line }, ...(plan === file.now ? [] : [{ id: "better", kind: "better" as const, points: file.better.line }])] : [{ id: "now", kind: "better", points: file.now.line }];
    const marks: MapMark[] = [{ id: "depot", kind: "depot", at: file.loop.depot, name: file.loop.depot.name }, ...plan.stops.map((s, i) => ({ id: s.id, kind: "stop" as const, text: String(i + 1), at: s, tone: s.late > 0 ? ("bad" as const) : ("ink" as const), name: `Stop ${i + 1}: ${s.customer}, ${s.address}, ${clock(s.arrives)}` }))];
    return { lines, marks, look: file.now.line };
  }, [file, plan, compare]);
  return (
    <div className="relative min-w-0">
      <MapView label={`Map of the round ${file.loop.name}`} lines={view.lines} marks={view.marks} look={view.look} frame={file.loop.id} className="h-[46rem] max-md:h-96" pad={{ top: 60, right: 100, bottom: 80, left: 60 }}>
        <MapKey items={compare ? [["better", plan === file.now ? "As planned now" : "Better order"], ...(plan === file.now ? [] : [["before", "As planned now"]] as [MapLine["kind"], string][])] : [["better", "The way"]]} />
      </MapView>
      {children}
    </div>
  );
}

const less = (now: number, next: number) => (now ? Math.round(((next - now) / now) * 1000) / 10 : 0);
function Compare({ file, busy, may, plan, onPlan, onApply, onEdit }: { file: LoopFile; busy: boolean; may: boolean; plan: "better" | "now"; onPlan: (p: "better" | "now") => void; onApply: () => void; onEdit: () => void }) {
  const { now: a, better: b, why } = file;
  const all = a.stops.length;
  const rows: [string, string, string, string][] = [
    ["Distance", km(a.km), km(b.km), `${less(a.km, b.km)}%`],
    ["Time", length(a.minutes), length(b.minutes), `${b.minutes - a.minutes} min`],
    ["Fuel", mad(a.fuel), mad(b.fuel), `${count(b.fuel - a.fuel)} MAD`],
    ["Stops in time", `${a.inWindow} of ${all}`, `${b.inWindow} of ${all}`, b.inWindow === a.inWindow ? "same" : `${b.inWindow > a.inWindow ? "+" : ""}${b.inWindow - a.inWindow}`],
    ["CO2", `${count(a.co2)} kg`, `${count(b.co2)} kg`, `${less(a.co2, b.co2)}%`],
  ];
  return (
    <Card className="absolute right-3 bottom-12 w-[25rem] max-w-[calc(100%-1.5rem)] p-4 shadow-lg max-md:static max-md:mt-3 max-md:w-full max-md:max-w-none max-md:shadow-none">
      <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="font-medium">There is a better order</h2><ByAgent className="mt-1">Worked out by the Route Agent</ByAgent></div></div>
      <table className="w-full text-[0.8125rem]">
        <caption className="sr-only">The two orders side by side</caption>
        <thead className="text-xs text-soft"><tr><th scope="col" className="sr-only">What</th><th scope="col" className="pb-1 text-right font-normal">Now</th><th scope="col" className="pb-1 text-right font-normal">Better</th><th scope="col" className="pb-1 text-right font-normal">Change</th></tr></thead>
        <tbody>{rows.map(([name, x, y, z]) => <tr key={name} className="border-t"><th scope="row" className="py-2 text-left font-normal text-soft">{name}</th><td className="figure text-right text-soft">{x}</td><td className="figure pl-3 text-right font-medium">{y}</td><td className="pl-3 text-right"><Tag tone={z.startsWith("-") || z.startsWith("+") ? "lime" : "plain"} className="figure">{z.replace("-", "−")}</Tag></td></tr>)}</tbody>
      </table>
      {why.length > 0 && <ul className="mt-2 grid gap-1 rounded-xl bg-tint p-3 text-xs">{why.map((w) => <li key={w}>{w}</li>)}</ul>}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">{may && <Button variant="dark" size="sm" disabled={busy} onClick={onApply}><Check />Use this order</Button>}{may && <Button variant="outline" size="sm" onClick={onEdit}>Edit stops</Button>}<Button variant="ghost" size="sm" onClick={() => onPlan(plan === "now" ? "better" : "now")}>{plan === "now" ? "Show the better one" : "Show the one now"}</Button></div>
    </Card>
  );
}

/** Drag the stops, or move them with the arrows. Every change is checked on the server. */
function EditStops({ file, onClose }: { file: LoopFile; onClose: () => void }) {
  const [order, setOrder] = useState(file.now.stops.map((s) => s.id));
  const [tryOrder, trial] = api.useTryOrderMutation();
  const [save, { isLoading, error }] = api.useSaveOrderMutation();
  const plan = trial.data?.now ?? file.now;
  const by = new Map(plan.stops.map((s) => [s.id, s]));
  const same = order.every((id, i) => id === file.now.stops[i].id);
  const dKm = Math.round((plan.km - file.now.km) * 10) / 10;
  const dMin = plan.minutes - file.now.minutes;
  const late = plan.stops.filter((s) => s.late > 0);
  const check = (ids: string[]) => void tryOrder({ id: file.loop.id, stops: ids });
  const put = (ids: string[]) => { setOrder(ids); check(ids); };
  const move = (i: number, by1: 1 | -1) => { const next = [...order]; [next[i], next[i + by1]] = [next[i + by1], next[i]]; put(next); };
  return (
    <FormDialog open wide onClose={onClose} title={`Edit the stops of ${file.loop.name}`} note="Drag a stop, or use its arrows. Times and distance follow." submit="Save the order" busy={isLoading} error={otherError(error, [])} onSubmit={async () => { if (await act(save({ id: file.loop.id, stops: order }), "The new order is saved")) onClose(); }}>
      <p aria-live="polite" className={cn("rounded-xl px-3.5 py-2.5 text-[0.8125rem]", late.length ? "bg-warn-soft text-warn-ink" : "bg-tint")}>{same ? `${km(plan.km)} and ${length(plan.minutes)} as planned now.` : `Your order ${dKm > 0 ? `adds ${dKm} km` : dKm < 0 ? `saves ${-dKm} km` : "is just as long"}${dMin ? ` and ${dMin > 0 ? "takes" : "saves"} ${length(Math.abs(dMin))}${dMin > 0 ? " more" : ""}` : ""}.`}{late.length > 0 && ` ${plural(late.length, "stop")} would be late.`}</p>
      <Reorder.Group axis="y" values={order} onReorder={setOrder} className="grid gap-1">
        {order.map((id, i) => {
          const s = by.get(id)!;
          return (
            <Reorder.Item key={id} value={id} onDragEnd={() => check(order)} className="flex cursor-grab items-center gap-2.5 rounded-xl border bg-sheet px-2.5 py-2 text-[0.8125rem] active:cursor-grabbing">
              <GripVertical className="size-4 shrink-0 text-soft" aria-hidden />
              <span className="figure w-5 text-center font-medium">{i + 1}</span>
              <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{s.customer}, {s.address}</span><span className="text-xs text-soft">open {s.from} to {s.to}</span></span>
              <span className={cn("figure w-24 text-right", s.late > 0 && "text-bad-ink")}>{clock(s.arrives)}{s.late > 0 && <span className="block text-xs">{length(s.late)} late</span>}</span>
              <span className="flex"><Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${s.customer} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button><Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${s.customer} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button></span>
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
      <Button type="button" variant="ghost" size="sm" className="justify-self-start text-brand-ink" onClick={() => put(file.better.stops.map((s) => s.id))}>Take the order of the Route Agent, {km(file.better.km)}</Button>
    </FormDialog>
  );
}
