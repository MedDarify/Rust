"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { cn } from "cn";
import { Logo } from "@/components/art/logo";
import { type MapLine, type MapMark, MapView } from "@/components/map/map-view";
import { Loading, Tag } from "@/components/shared/bits";
import { Progress } from "@/components/shared/pieces";
import { TruckView } from "@/components/three/truck-view";
import { plural } from "@/lib/format";
import { cutAt } from "@/lib/geo";
import { useNow } from "@/lib/hooks";
import { messageOf, statusOf } from "@/lib/problem";
import { ago, clock, dayLong, dayOf, setZone, span, today } from "@/lib/time";
import type { Track } from "@/lib/types";
import { api } from "@/store/api";

/** What a customer sees behind a shared link: one load, and nothing else of the company. */
export function TrackPage({ token }: { token: string }) {
  const q = api.useTrackQuery(token, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  if (q.data) setZone(q.data.timezone);
  return (
    <div className="flex min-h-dvh flex-col lg:p-3">
      <div className="flex flex-1 flex-col bg-sheet px-4 pb-8 sm:px-8 lg:rounded-[1.875rem] lg:border-[3px] lg:border-sheet lg:shadow-[0_30px_80px_-50px_rgb(0_0_0/0.35)]">
        <header className="flex items-center justify-between gap-4 py-5"><Link href="/" className="ring-focus rounded-xl"><Logo /></Link>{q.data && <span className="figure text-[0.8125rem] text-soft">{q.data.shipment}</span>}</header>
        <main className="flex-1">{q.data ? <Way t={q.data} /> : q.error ? <Gone error={q.error} /> : <Loading rows={3} />}</main>
      </div>
    </div>
  );
}

function Gone({ error }: { error: unknown }) {
  const old = statusOf(error) === 404;
  return (
    <div className="mx-auto grid max-w-3xl justify-items-center pt-10 text-center">
      <TruckView label="A parked truck" className="h-72 w-full" />
      <h1 className="thin text-4xl sm:text-5xl">{old ? "This link has ended" : "We cannot reach the truck"}</h1>
      <p className="mt-3 max-w-[44ch] text-soft">{old ? "Tracking links work for a few days. Ask the person who sent it to you for a new one." : messageOf(error)}</p>
    </div>
  );
}

const dayName = (at: string) => (dayOf(at) === today() ? "today" : dayLong(at));
function Way({ t }: { t: Track }) {
  const now = useNow() || Date.parse(t.seenAt);
  const done = t.state === "DELIVERED";
  const off = t.state === "CANCELLED";
  const moving = t.state === "MOVING";
  const late = moving && t.risk === "LATE";
  const at = t.doneAt ?? t.eta;
  const { lines, marks, look } = useMemo(() => {
    const here = { lat: t.lat, lng: t.lng };
    const [behind, ahead] = done ? [t.line, []] : moving ? cutAt(t.line, here) : [[], t.line];
    const ls: MapLine[] = [{ id: "ahead", kind: "ahead", points: ahead }, { id: "done", kind: "done", points: behind }];
    const ms: MapMark[] = [{ id: "from", at: t.line[0] ?? here, kind: "from", name: `Start in ${t.pickup.city}`, text: t.pickup.city }, { id: "to", at: t.line.at(-1) ?? here, kind: "to", name: `Goal in ${t.drop.city}`, text: t.drop.city }];
    if (moving) ms.push({ id: "truck", at: here, kind: "truck", tone: late ? "bad" : "brand", name: `The truck, near ${t.near}`, heading: t.heading });
    return { lines: ls, marks: ms, look: t.line.length ? t.line : [here] };
  }, [t, done, moving, late]);
  const steps = [
    { name: `Loaded in ${t.pickup.city}`, note: moving || done ? span(t.pickup.from, t.pickup.to) : `planned ${dayName(t.pickup.from)}, ${span(t.pickup.from, t.pickup.to)}`, on: moving || done },
    { name: "On the road", note: done ? "arrived" : moving ? `near ${t.near}, seen ${ago(t.seenAt, now)}` : "not yet", on: moving || done },
    { name: `Delivered in ${t.drop.city}`, note: done && t.doneAt ? `${dayName(t.doneAt)} at ${clock(t.doneAt)}` : `window ${dayName(t.drop.from)}, ${span(t.drop.from, t.drop.to)}`, on: done },
  ];
  return (
    <div className="mx-auto grid max-w-7xl gap-6 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-10">
      <section className="flex flex-col">
        <p className="flex flex-wrap items-center gap-2 text-soft">{t.goods} for {t.customer}{late ? <Tag tone="bad">Late</Tag> : moving ? <Tag tone="brand">On the road</Tag> : done ? <Tag tone="good">Delivered</Tag> : off ? <Tag>Cancelled</Tag> : <Tag>Not left yet</Tag>}</p>
        <h1 aria-live="polite" className="thin mt-3 text-[2.75rem] leading-[1.02] text-balance sm:text-6xl">{off ? "This load was cancelled" : done ? `Arrived at ${clock(at!)}` : at ? `Arrives at ${clock(at)}` : "The arrival is not known yet"}</h1>
        {at && !off && <p className="mt-3 text-lg text-soft">{dayName(at).replace(/^today$/, "Today")}, in {t.drop.city}.{!done && ` Your window is ${span(t.drop.from, t.drop.to)}.`}</p>}
        {!off && <Progress value={done ? 1 : t.progress} tone={late ? "bad" : "brand"} className="mt-8" />}
        <ol className="mt-6 grid gap-0">
          {steps.map((s, i) => (
            <li key={s.name} className="relative flex gap-3.5 pb-6 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden className={cn("absolute top-7 bottom-0 left-3 w-px", steps[i + 1].on ? "bg-ink" : "bg-quiet")} />}
              <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full", s.on ? "bg-ink text-sheet" : "border-2 border-quiet")}>{s.on && <Check className="size-3.5" />}</span>
              <span><span className={cn("block font-medium", !s.on && "text-soft")}>{s.name}</span><span className="block text-sm text-soft">{s.note}</span></span>
            </li>
          ))}
        </ol>
        <dl className="mt-auto grid grid-cols-2 gap-4 border-t pt-5 text-sm max-lg:mt-8 sm:grid-cols-3">
          <div><dt className="text-soft">Size</dt><dd className="font-medium">{plural(t.pallets, "pallet")}</dd></div>
          <div><dt className="text-soft">Place</dt><dd className="font-medium">{t.drop.name}</dd></div>
          {t.driver && <div><dt className="text-soft">Driver</dt><dd className="font-medium">{t.driver}</dd></div>}
        </dl>
      </section>
      <div className="grid gap-4">
        <MapView label={`Map of the way from ${t.pickup.city} to ${t.drop.city}`} lines={lines} marks={marks} look={look} frame="way" className="h-[min(30rem,56dvh)]" />
        <TruckView label="The truck" moving={moving} cold={false} className="h-56 rounded-2xl bg-panel" />
      </div>
    </div>
  );
}
