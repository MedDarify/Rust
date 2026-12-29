"use client";

import { ArrowUpRight, Construction, LayoutList, Map as MapIcon, Snowflake, SquareSplitHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { MapKey, type MapLine, type MapMark, MapView } from "@/components/map/map-view";
import { networkMap } from "@/components/map/network";
import { Card, Choices, Empty, Load, Pair, Panel, PersonMark, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField } from "@/components/shared/form";
import { Progress } from "@/components/shared/pieces";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { degrees, km, plural } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { SHIPMENT } from "@/lib/names";
import { clock, length, when } from "@/lib/time";
import type { Network, Truck } from "@/lib/types";
import { api } from "@/store/api";
import { lateness, windowOf } from "@/components/shipment/parts";

type Show = "all" | "OK" | "RISK" | "LATE" | "cold";
const stateOf = (t: Truck) => (t.state === "OK" ? "MOVING" : t.state);

export function Tracking() {
  const can = useCan();
  const [view, setView] = useParam("view", "split", ["split", "map", "list"]);
  const [show, setShow] = useParam<Show>("show", "all", ["all", "OK", "RISK", "LATE", "cold"]);
  const [picked, setPicked] = useParam("s", "");
  const [word, setWord] = useState("");
  const [places, setPlaces] = useState(false);
  const net = api.useNetworkQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  const [jam, setJam] = useState(false);
  const trucks = useMemo(() => net.data?.trucks ?? [], [net.data]);
  const fits = (t: Truck) => (show === "all" || (show === "cold" ? t.cold : t.state === show)) && (!word || `${t.shipment} ${t.customer} ${t.driver} ${t.vehicle} ${t.from} ${t.to}`.toLowerCase().includes(word.toLowerCase()));
  const list = trucks.filter(fits).sort((a, b) => "LATERISKOK".indexOf(a.state) - "LATERISKOK".indexOf(b.state) || a.shipment.localeCompare(b.shipment));
  const jams = (net.data?.roads ?? []).filter((r) => r.jam);
  const n = (s: Show) => trucks.filter((t) => (s === "cold" ? t.cold : t.state === s)).length;
  return (
    <Page crumbs={[{ name: "Operations" }, { name: "Tracking" }]} title="Tracking" watch actions={can("load") && <Button variant="outline" onClick={() => setJam(true)}><Construction />Report a jam</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="Trucks" value={show} onChange={setShow} options={[{ value: "all", label: "All", count: trucks.length }, { value: "OK", label: "In time", count: n("OK") }, { value: "RISK", label: "At risk", count: n("RISK") }, { value: "LATE", label: "Late", count: n("LATE") }, { value: "cold", label: "Cold", count: n("cold") }]} />
        <SearchField label="Truck, driver or town" value={word} onChange={setWord} className="w-60 max-sm:w-full" />
        <Choices label="View" className="lg:ml-auto" value={view} onChange={setView} options={[{ value: "split", label: <><SquareSplitHorizontal className="size-3.5" aria-hidden />Both</> }, { value: "map", label: <><MapIcon className="size-3.5" aria-hidden />Map</> }, { value: "list", label: <><LayoutList className="size-3.5" aria-hidden />List</> }]} />
      </div>
      <Load q={net}>
        {(data) => (
          <div className={cn("grid gap-4", view === "split" && "lg:grid-cols-[21rem_minmax(0,1fr)]")}>
            {view !== "map" && (
              <Panel title={plural(list.length, "truck")} className={cn(view === "list" && "bg-transparent p-0! [&>header]:hidden")}>
                <ul className={cn("quiet-scroll grid content-start gap-2", view === "split" ? "-mx-1.5 max-h-[39rem] overflow-y-auto px-1.5 max-lg:max-h-80" : "sm:grid-cols-2 xl:grid-cols-3 [&_article]:bg-panel")}>
                  {list.map((t) => <li key={t.shipment}><TruckCard truck={t} on={picked === t.shipment} onPick={() => setPicked(picked === t.shipment ? "" : t.shipment)} /></li>)}
                </ul>
                {!list.length && <Empty title="No truck fits">{trucks.length ? "Try another filter." : "Nobody is on the road right now."}</Empty>}
              </Panel>
            )}
            {view !== "list" && <BigMap net={data} list={list} picked={picked} onPick={setPicked} places={places} onPlaces={setPlaces} />}
          </div>
        )}
      </Load>
      {jams.length > 0 && (
        <Panel className="mt-4" title="Jams on our roads" note="The agents plan around them.">
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{jams.map((r) => <JamCard key={r.id} road={r} may={can("load")} />)}</ul>
        </Panel>
      )}
      {jam && net.data && <JamDialog net={net.data} onClose={() => setJam(false)} />}
    </Page>
  );
}

function TruckCard({ truck: t, on, onPick }: { truck: Truck; on: boolean; onPick: () => void }) {
  return (
    <article className={cn("relative rounded-xl bg-sheet p-3 outline-2 -outline-offset-2", on ? "outline-[var(--c1)]" : "outline-transparent")}>
      <div className="flex items-center gap-2.5">
        <PersonMark name={t.driver} className="size-8" />
        <div className="min-w-0 flex-1 leading-snug"><button type="button" aria-pressed={on} onClick={onPick} className="ring-focus block max-w-full truncate rounded-sm text-left text-[0.8125rem] font-medium after:absolute after:inset-0">{t.driver}</button><p className="figure truncate text-xs text-soft">{t.vehicle}, {t.shipment}</p></div>
        <StateTag of={SHIPMENT} value={stateOf(t)} />
      </div>
      <p className="mt-2.5 flex items-center justify-between gap-2 text-[0.8125rem]"><span className="flex items-center gap-1.5 truncate">{t.cold && <Snowflake className="size-3.5 text-[var(--c4)]" aria-label="cold load" />}{t.from} to {t.to}</span><span className="figure shrink-0 text-soft">{t.speed ? `${t.speed} km/h` : "stands"}</span></p>
      <Progress className="mt-2" value={t.progress} tone={t.state === "LATE" ? "bad" : t.state === "RISK" ? "warn" : "brand"} />
    </article>
  );
}

function BigMap({ net, list, picked, onPick, places, onPlaces }: { net: Network; list: Truck[]; picked: string; onPick: (id: string) => void; places: boolean; onPlaces: (v: boolean) => void }) {
  const { data: file } = api.useShipmentQuery(picked, { skip: !picked });
  const { data: detour } = api.useDetourQuery(picked, { skip: !picked || !file || file.shipment.lateMinutes <= 0 });
  const mine = file?.shipment.id === picked && picked ? file : undefined;
  const shown = useMemo(() => new Set(list.map((t) => t.shipment)), [list]);
  const view = useMemo(() => {
    const base = networkMap(net, undefined, places);
    const lines: MapLine[] = [...base.lines];
    const marks: MapMark[] = base.marks.filter((m) => m.kind === "place" || shown.has(m.id));
    if (mine) {
      const s = mine.shipment;
      lines.push({ id: "done", kind: "done", points: mine.line }, { id: "ahead", kind: "ahead", points: mine.ahead });
      if (detour?.found) lines.push({ id: "better", kind: "better", points: detour.line });
      marks.push({ id: "from", kind: "from", at: s.pickup, name: `Pickup in ${s.pickup.city}`, text: s.pickup.city }, { id: "to", kind: "to", at: s.drop, name: `Delivery in ${s.drop.city}`, text: s.drop.city });
    }
    return { lines, marks, look: mine ? [...mine.line, ...mine.ahead, mine.shipment.pickup, mine.shipment.drop] : base.look };
  }, [net, mine, detour, places, shown]);
  return (
    <MapView label="All trucks on the map" lines={view.lines} marks={view.marks} look={view.look} frame={mine ? picked : "all"} picked={picked} onPick={(id) => shown.has(id) && onPick(id)} className="h-[44rem] max-lg:h-[32rem]" pad={mine ? { top: 60, right: 80, bottom: 60, left: 380 } : undefined}>
      <div className="absolute top-3 left-3 flex flex-wrap gap-2"><button type="button" aria-pressed={places} onClick={() => onPlaces(!places)} className={cn("ring-focus h-9 rounded-full px-3.5 text-[0.8125rem] shadow-sm", places ? "bg-ink text-sheet" : "bg-sheet")}>Warehouses</button></div>
      {mine && <Follow file={mine} detour={detour?.found ? { via: detour.via, saves: detour.saves } : undefined} onClose={() => onPick("")} />}
      <MapKey className={mine ? "max-lg:hidden" : ""} items={[["road", "Our roads"], ["jam", "Jam"], ...(mine ? [["done", "Behind"], ["ahead", "Ahead"]] as [MapLine["kind"], string][] : []), ...(detour?.found && mine ? [["better", "Way around"]] as [MapLine["kind"], string][] : [])]} />
    </MapView>
  );
}

/** The card of the truck you follow. */
function Follow({ file, detour, onClose }: { file: NonNullable<ReturnType<typeof api.useShipmentQuery>["data"]>; detour?: { via: string; saves: number }; onClose: () => void }) {
  const s = file.shipment;
  const { data: v } = api.useVehicleQuery(s.vehicleId, { skip: !s.vehicleId });
  return (
    <Card className="absolute top-15 left-3 w-80 max-w-[calc(100%-5rem)] p-4 shadow-lg max-sm:top-auto max-sm:bottom-3 max-sm:max-w-[calc(100%-1.5rem)]">
      <div className="flex items-start justify-between gap-2"><div><p className="figure text-xs text-soft">{s.id}, {s.vehicleId}</p><h2 className="text-base leading-snug font-medium">{s.pickup.city} to {s.drop.city}</h2></div><Button variant="ghost" size="icon-sm" aria-label="Stop following" onClick={onClose}><X /></Button></div>
      <TruckView label={`Truck ${s.vehicleId}`} color={v?.vehicle.color} cold={s.cold} moving={s.speed > 0} className="my-1 h-32 max-sm:hidden" />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        <Pair label="Arrives" tone={s.lateMinutes > 0 ? "bad" : "good"}>{s.eta ? when(s.eta) : "unknown"}<span className="block text-xs font-normal">{lateness(s)}</span></Pair>
        <Pair label="Window">{windowOf(s.drop)}</Pair>
        <Pair label="Driver">{s.driver}</Pair>
        <Pair label="Now">{s.resting ? "resting" : `${s.speed} km/h`}<span className="block text-xs font-normal text-soft">near {s.near}</span></Pair>
        <Pair label="Left to go">{km(Math.max(0, s.km - s.kmDone))}</Pair>
        {s.cold ? <Pair label="Fridge">{degrees(s.tempNow)}</Pair> : <Pair label="Load">{plural(s.pallets, "pallet")}</Pair>}
      </dl>
      {detour && <p className="mt-3 rounded-lg bg-tint px-3 py-2 text-xs text-brand-ink">Over {detour.via} it would arrive {length(detour.saves)} earlier.</p>}
      <Button className="mt-3 w-full" variant="dark" nativeButton={false} render={<Link href={`/app/shipments/${s.id}`} />}>Open the shipment<ArrowUpRight /></Button>
    </Card>
  );
}

function JamCard({ road: r, may }: { road: Network["roads"][number]; may: boolean }) {
  const [set, { isLoading }] = api.useSetJamMutation();
  return <li className="flex items-center gap-3 rounded-xl bg-sheet p-3 text-[0.8125rem]"><Tag tone="bad">{r.ref}</Tag><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{r.from} to {r.to}</span><span className="block text-xs text-soft">{r.reason}, {r.speed} km/h{r.until && `, until about ${clock(r.until)}`}</span></span>{may && <Button size="sm" variant="ghost" disabled={isLoading} onClick={() => act(set({ road: r.id, speed: 0, minutes: 0, reason: "" }), `The ${r.ref} is clear`)}>Clear</Button>}</li>;
}

const REASONS = ["Accident", "Road works, one lane is open", "Heavy traffic", "Fog", "Police check"];
function JamDialog({ net, onClose }: { net: Network; onClose: () => void }) {
  const [road, setRoad] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [speed, setSpeed] = useState("20");
  const [minutes, setMinutes] = useState("90");
  const [set, { isLoading, error }] = api.useSetJamMutation();
  return (
    <FormDialog open onClose={onClose} title="Report a jam" note="The arrival of every truck on this road is worked out again. The agents look for a way around." submit="Report it" busy={isLoading} error={otherError(error, ["road", "speed", "minutes"])} onSubmit={async () => { if (await act(set({ road, speed: Number(speed) || 0, minutes: Number(minutes) || 0, reason }), "Jam reported")) onClose(); }}>
      <PickField label="Road" value={road} onChange={setRoad} error={errorOf(error, "road")} options={net.roads.filter((r) => !r.jam).map((r) => ({ value: r.id, label: `${r.ref}, ${r.from} to ${r.to}` }))} />
      <PickField label="What is it?" value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
      <div className="grid grid-cols-2 gap-3"><TextField label="Speed there" type="number" min={5} max={60} after="km/h" value={speed} onChange={(e) => setSpeed(e.target.value)} error={errorOf(error, "speed")} /><TextField label="Lasts about" type="number" min={10} max={720} after="min" value={minutes} onChange={(e) => setMinutes(e.target.value)} error={errorOf(error, "minutes")} /></div>
    </FormDialog>
  );
}
