import { Truck } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Orb } from "@/components/art/logo";
import { Brand, StateTag } from "@/components/shared/bits";
import { SHIPMENT, stateOf } from "@/lib/names";
import { clock, dayOf, length, plainDay, span, today } from "@/lib/time";
import type { Detour, Leg, Shipment } from "@/lib/types";

export const wayOf = (s: { pickup: { city: string }; drop: { city: string } }) => `${s.pickup.city} to ${s.drop.city}`;
export const ShipmentTag = ({ shipment: s, className }: { shipment: Shipment; className?: string }) => <StateTag of={SHIPMENT} value={stateOf(s)} className={className} />;
/** When it should be there: the window, with the day when it is not today. */
export const windowOf = (stop: { from: string; to: string }) => (dayOf(stop.from) === today() ? span(stop.from, stop.to) : `${plainDay(dayOf(stop.from), { weekday: "short", day: "numeric", month: "short" })}, ${span(stop.from, stop.to)}`);
/** What to say about the arrival, in one or two words. */
export const lateness = (s: Shipment) => (s.lateMinutes > 0 ? `${length(s.lateMinutes)} late` : "in time");

/** One shipment as a card that opens its page. */
export function ShipmentCard({ shipment: s, on, onPick, children }: { shipment: Shipment; on?: boolean; onPick?: () => void; children?: React.ReactNode }) {
  const head = <span className="flex items-center gap-2 text-sm font-medium"><Brand name={s.customer} color={s.color} className="size-6 rounded-md text-[0.6875rem]" /><span className="truncate">{s.customer}</span></span>;
  return (
    <article className={cn("relative rounded-xl bg-sheet p-3 outline-2 -outline-offset-2", on ? "outline-[var(--c1)]" : "outline-transparent")}>
      <div className="mb-2 flex items-center justify-between gap-2"><span className="figure text-xs text-soft">{s.id}</span><ShipmentTag shipment={s} /></div>
      {onPick ? <button type="button" aria-pressed={on} onClick={onPick} className="ring-focus block w-full rounded-md text-left after:absolute after:inset-0">{head}</button> : <Link href={`/app/shipments/${s.id}`} className="ring-focus block rounded-md after:absolute after:inset-0">{head}</Link>}
      <dl className="relative mt-2.5 grid gap-1.5 rounded-lg bg-panel px-2.5 py-2 text-[0.8125rem]">
        <span aria-hidden className="absolute top-[1.125rem] bottom-[1.125rem] left-[0.8125rem] w-px bg-quiet" />
        <Stop kind="from" city={s.pickup.city} at={s.leftAt ?? s.leavesAt} />
        <Stop kind="to" city={s.drop.city} at={s.doneAt ?? s.eta ?? s.drop.to} late={s.lateMinutes > 0} />
      </dl>
      {children}
    </article>
  );
}
function Stop({ kind, city, at, late }: { kind: "from" | "to"; city: string; at: string; late?: boolean }) {
  return <div className="relative flex items-center gap-2"><span aria-hidden className={cn("size-[7px] rounded-full", kind === "from" ? "bg-ink" : "bg-sheet ring-2 ring-[var(--c1)] ring-inset")} /><dt className="truncate">{city}</dt><dd className={cn("figure ml-auto", late ? "font-medium text-bad-ink" : "text-soft")}>{dayOf(at) === today() ? clock(at) : `${plainDay(dayOf(at), { weekday: "short" })} ${clock(at)}`}</dd></div>;
}

type Dot = { at: number; name: string; note: string; tone?: "bad"; weight: number };
/** The way as one line: what is behind, where the truck is, the jam ahead and the way around it. */
export function WayStrip({ shipment: s, legs, detour, className }: { shipment: Shipment; legs: Leg[]; detour?: Detour; className?: string }) {
  if (!legs.length) return null;
  const ends = legs.reduce<number[]>((all, l) => [...all, (all.at(-1) ?? 0) + l.km], []);
  const all = ends.at(-1) || 1;
  const here = Math.min(1, Math.max(0, s.progress));
  const at = (i: number) => (i < 0 ? 0 : ends[i] / all);
  const jams = legs.flatMap((l, i) => (l.jam && !l.passed ? [{ from: Math.max(here, at(i - 1)), to: at(i), leg: l }] : []));
  const dots: Dot[] = [
    { at: 0, name: s.pickup.city, note: clock(s.leftAt ?? s.leavesAt), weight: 9 },
    ...legs.slice(0, -1).filter((l) => l.to !== s.pickup.city && l.to !== s.drop.city).map((l) => ({ at: at(legs.indexOf(l)), name: l.to, note: clock(l.at), weight: l.jam ? 5 : 1 })),
    { at: 1, name: s.drop.city, note: clock(s.doneAt ?? s.eta ?? s.drop.to), weight: 9, ...(s.lateMinutes > 0 && { tone: "bad" as const }) },
  ];
  // Names that would touch each other are left out, the less important ones first.
  const said: Dot[] = [];
  for (const d of [...dots].sort((a, b) => b.weight - a.weight || a.at - b.at)) if (said.every((x) => Math.abs(x.at - d.at) > 0.155)) said.push(d);
  const place = (name: string) => dots.find((d) => d.name === name)?.at;
  const out = detour?.found ? place(detour.leavesAt) : undefined;
  const back = detour?.found ? (place(detour.joinsAt) ?? (detour.joinsAt === s.drop.city ? 1 : undefined)) : undefined;
  const arc = out !== undefined && back !== undefined && back > out;
  const pos = (x: number) => ({ left: `${x * 100}%` });
  return (
    <div className={cn("relative px-3", arc ? "pt-14" : "pt-5", className)}>
      <div className="relative h-1">
        <span className="absolute inset-0 rounded-full bg-quiet/70" />
        <span className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${here * 100}%` }} />
        {jams.map((j) => <span key={j.leg.road} className="absolute inset-y-0 rounded-full bg-bad" style={{ left: `${j.from * 100}%`, width: `${(j.to - j.from) * 100}%` }} />)}
        {arc && (
          <>
            <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute bottom-0.5 h-9 overflow-visible" style={{ left: `${out * 100}%`, width: `${(back - out) * 100}%` }}><path d="M0 40C8 4 14 2 24 2H76C86 2 92 4 100 40" fill="none" stroke="var(--c1)" strokeWidth="2" strokeDasharray="1 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
            <span className="absolute bottom-6 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-sheet py-0.5 pr-3 pl-0.5 text-xs whitespace-nowrap shadow-sm" style={pos(Math.min(0.8, Math.max(0.2, (out + back) / 2)))}><Orb className="size-5" /><span className="font-medium">{detour!.via}</span><span className="text-brand-ink">{length(detour!.saves)} faster</span></span>
          </>
        )}
        {dots.map((d) => <span key={d.name + d.at} aria-hidden style={pos(d.at)} className={cn("absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full", d.at === 1 ? "size-3 bg-panel ring-[3px] ring-ink" : d.at <= here ? "bg-ink" : "bg-panel ring-2 ring-quiet")} />)}
        {s.state === "MOVING" && <span aria-hidden style={pos(here)} className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-sheet ring-4 ring-panel"><Truck className="size-4" /></span>}
      </div>
      <ol className="relative mt-4 h-9 text-xs">
        {[...said].sort((a, b) => a.at - b.at).map((d) => (
          <li key={d.name + d.at} style={pos(d.at)} className={cn("absolute whitespace-nowrap", d.at < 0.04 ? "-translate-x-3 text-left" : d.at > 0.96 ? "-translate-x-[calc(100%-0.75rem)] text-right" : "-translate-x-1/2 text-center", d.weight < 5 && "max-sm:hidden")}>
            <span className="block font-medium">{d.name}</span><span className={cn("figure", d.tone === "bad" ? "text-bad-ink" : "text-soft")}>{d.note}</span>
          </li>
        ))}
      </ol>
      {jams.length > 0 && <p className="mt-1 text-xs text-bad-ink">{jams.map((j) => `${j.leg.ref} between ${j.leg.from} and ${j.leg.to}: ${length(j.leg.slower)} slower than normal`).join(". ")}</p>}
    </div>
  );
}
