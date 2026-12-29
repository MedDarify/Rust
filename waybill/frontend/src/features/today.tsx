"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard, useDecide } from "@/components/agents/proposal";
import { Orb } from "@/components/art/logo";
import { Timeline, viewFrom } from "@/components/dispatch/timeline";
import { DeliveriesByHour } from "@/components/charts/charts";
import { MapKey, MapView } from "@/components/map/map-view";
import { networkMap } from "@/components/map/network";
import { Card, Change, Empty, Failed, Figure, Figures, Load, Loading, Panel, PersonMark, Tag } from "@/components/shared/bits";
import { Count } from "@/components/shared/pieces";
import { lateness, ShipmentTag, WayStrip, wayOf, windowOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { change, count, degrees, firstName, km, plural, share, tons, whole } from "@/lib/format";
import { useCan, useNow } from "@/lib/hooks";
import { ago, clock, dayLong, greeting, hourOf, length, when } from "@/lib/time";
import type { Proposal, Pulse, Shipment } from "@/lib/types";
import { showDrawer, useStoreDispatch } from "@/store";
import { api } from "@/store/api";

const round = (n: number) => count(Math.round(n));

export function Today() {
  const { data: me } = api.useMeQuery();
  const pulse = api.usePulseQuery();
  const can = useCan();
  const now = useNow() || Date.parse(pulse.data?.at ?? "") || 0;
  return (
    <Page
      crumbs={[{ name: now ? `${dayLong(now)}, ${clock(now)}` : "Today" }]}
      title={`${greeting(now ? hourOf(now) : 9)}, ${firstName(me?.user.name ?? "")}`}
      note="Here is what needs you today."
      watch
      actions={can("load") && <Button nativeButton={false} render={<Link href="/app/shipments/new" />}><Plus />New shipment</Button>}
    >
      <Load q={pulse} rows={3}>
        {(p) => (
          <>
            <Numbers p={p} />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
              <div className="grid content-start gap-4">
                <Hero />
                <div className="grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  <NetworkMap moving={p.moving} />
                  <DeliveriesByHour hours={p.hours} />
                </div>
              </div>
              <BriefPanel causes={p.causes} />
            </div>
            <Crew />
          </>
        )}
      </Load>
    </Page>
  );
}

function Numbers({ p }: { p: Pulse }) {
  const { data: cases } = api.useCasesQuery({ size: 1 });
  return (
    <Figures>
      <Figure label="Active shipments" href="/app/shipments" value={<Count value={p.active} format={round} />}>{plural(p.open, "load")} without a driver</Figure>
      <Figure label="On the road" href="/app/tracking" value={<Count value={p.moving} format={round} />}>{p.loading ? `${count(p.loading)} more at the ramp` : "none at the ramp now"}</Figure>
      <Figure label="Delivered today" href="/app/shipments?state=DELIVERED" value={<Count value={p.deliveredToday} format={round} />} chip={<Change value={change(p.deliveredToday, p.deliveredBefore)} />}>{count(p.deliveredBefore)} yesterday by this time</Figure>
      <Figure label="Late" href="/app/shipments?state=LATE" value={<Count value={p.late} format={round} />} chip={p.late > 0 && <Tag tone="bad">needs you</Tag>}>{share(p.onTimeToday)} of today was on time</Figure>
      <Figure label="At risk" href="/app/shipments?state=RISK" value={<Count value={p.risk} format={round} />} chip={<Tag tone="brand">agents watch</Tag>}>may miss their window</Figure>
      <Figure label="Exceptions" href="/app/exceptions" value={<Count value={cases?.open ?? 0} format={round} />} chip={!!cases?.critical && <Tag tone="bad">{cases.critical} critical</Tag>}>{cases ? `${plural(cases.resolved, "case")} closed this month` : "loading"}</Figure>
    </Figures>
  );
}

/** The shipment that needs a decision most. When nothing is wrong, the one that arrives next. */
function useStar() {
  const trouble = api.useShipmentsQuery({ state: "TROUBLE", size: 6 });
  const calm = trouble.data?.shipments.length === 0;
  const road = api.useShipmentsQuery({ state: "MOVING", size: 6 }, { skip: !calm });
  const best = [...(trouble.data?.shipments ?? [])].sort((a, b) => b.lateMinutes - a.lateMinutes)[0] ?? road.data?.shipments[0];
  return { shipment: best, loading: trouble.isLoading || (calm && road.isLoading), error: trouble.error ?? road.error, retry: trouble.refetch };
}

function Hero() {
  const { shipment, loading, error, retry } = useStar();
  if (error) return <Failed error={error} retry={retry} />;
  if (loading) return <Loading rows={1} className="[&>*]:h-full" />;
  if (!shipment) return <Panel title="The road is empty"><Empty title="No truck is on the way right now">The next one shows up here as soon as it leaves.</Empty></Panel>;
  return <HeroCard key={shipment.id} shipment={shipment} />;
}

function HeroCard({ shipment: s }: { shipment: Shipment }) {
  const file = api.useShipmentQuery(s.id);
  const late = s.lateMinutes > 0;
  const { data: detour } = api.useDetourQuery(s.id, { skip: !late || !!s.rerouted });
  const { data: asks } = api.useProposalsQuery({ q: `=${s.id}`, state: "WAITING" });
  const { data: vehicle } = api.useVehicleQuery(s.vehicleId, { skip: !s.vehicleId });
  const { data: driver } = api.useDriverQuery(s.driverId, { skip: !s.driverId });
  const now = useNow();
  const { approve, busy } = useDecide();
  const can = useCan();
  const ask = asks?.proposals.find((p) => p.agent === "ROUTE");
  const v = vehicle?.vehicle;
  return (
    <section aria-label={`${s.id}, ${wayOf(s)}`} className="relative flex min-w-0 flex-col rounded-2xl bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {ask ? <ByAgent className="mb-2 rounded-full bg-sheet py-1 pr-3 pl-1">Route Agent asks, {ago(ask.createdAt, Math.max(now, Date.parse(ask.createdAt)))}</ByAgent> : <p className="mb-1 text-[0.8125rem] text-soft">{late ? "Needs you most" : "On the way now"}</p>}
          <h2 className="flex flex-wrap items-center gap-2.5"><Link href={`/app/shipments/${s.id}`} className="thin ring-focus rounded-md text-[1.625rem] leading-tight hover:underline hover:decoration-1 hover:underline-offset-4">{wayOf(s)}</Link><ShipmentTag shipment={s} /></h2>
          <p className="mt-0.5 text-[0.8125rem] text-soft">{s.id} for {s.customer}, {plural(s.pallets, "pallet")}</p>
        </div>
        <dl className="flex gap-6 text-right">
          <Time label="Window" value={windowOf(s.drop)} />
          <Time label="Expected now" value={s.eta ? clock(s.eta) : "not yet known"} note={s.eta ? lateness(s) : undefined} tone={late ? "text-bad-ink" : "text-good"} />
          {detour?.found && detour.eta && <Time label="With detour" value={clock(detour.eta)} note={detour.inside ? "inside the window" : `${length(detour.saves)} earlier`} tone="text-brand-ink" />}
        </dl>
      </div>

      <div className="relative mt-2 min-h-60 flex-1 sm:min-h-[19rem]">
        <TruckView label={`The truck of ${s.id}`} color={v?.color} cold={s.cold} moving={s.speed > 0} className="absolute! inset-0 md:right-20 md:left-28" />
        <dl className="pointer-events-none absolute inset-y-0 left-0 hidden content-center gap-2 md:grid">
          <Fact label="Driver" wide><span className="flex items-center gap-2"><PersonMark name={s.driver} className="size-6 text-[0.5625rem]" />{s.driver}</span></Fact>
          <Fact label="Speed">{s.resting ? "resting" : `${s.speed} km/h`}{s.road && !s.resting && <span className="font-normal text-soft"> on {s.road === "Town roads" ? "town roads" : `the ${s.road}`}</span>}</Fact>
          <Fact label="Driving today">{driver ? length(driver.driver.hoursToday * 60) : "loading"}<span className="font-normal text-soft"> of 9 h</span></Fact>
        </dl>
        <dl className="pointer-events-none absolute inset-y-0 right-0 hidden content-center justify-items-end gap-2 md:grid">
          {s.cold ? <Fact label="Fridge">{degrees(s.tempNow)}<span className="font-normal text-soft"> set {degrees(s.tempSet)}</span></Fact> : <Fact label="Load">{tons(s.kg)}<span className="font-normal text-soft"> {s.goods.toLowerCase()}</span></Fact>}
          <Fact label="Left to go">{km(Math.max(0, s.km - s.kmDone))}<span className="font-normal text-soft"> of {km(s.km)}</span></Fact>
          {v && <Fact label="Fuel">{Math.round(v.fuel)}%<span className="font-normal text-soft"> in {v.id}</span></Fact>}
        </dl>
      </div>
      {file.data && <WayStrip shipment={s} legs={file.data.legs} detour={detour} className="mt-2" />}
      {ask && can("decide") && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <Button variant="dark" disabled={busy} onClick={() => approve(ask)}>{ask.title}</Button>
          <Button variant="outline" nativeButton={false} render={<Link href={`/app/shipments/${s.id}`} />}>Open the shipment</Button>
          <p className="text-[0.8125rem] text-soft">{ask.effect}</p>
        </div>
      )}
    </section>
  );
}
const Time = ({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: string }) => <div><dt className="text-xs text-soft">{label}</dt><dd className={cn("figure text-lg leading-tight", tone)}>{value}{note && <span className="block text-xs">{note}</span>}</dd></div>;
const Fact = ({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) => <div className={cn("w-fit rounded-xl bg-sheet/92 px-3 py-2", wide && "pr-4")}><dt className="text-xs text-soft">{label}</dt><dd className="figure text-[0.8125rem] font-medium whitespace-nowrap">{children}</dd></div>;

function BriefPanel({ causes }: { causes: Pulse["causes"] }) {
  const brief = api.useBriefQuery();
  const dispatch = useStoreDispatch();
  const most = Math.max(1, ...causes.map((c) => c.count));
  const { data: badges } = api.useBadgesQuery();
  return (
    <Panel tone="agent" className="flex flex-col">
      <Load q={brief} rows={1}>
        {(b) => (
          <>
            <header className="flex items-center gap-3"><Orb className="size-9" live /><div><h2 className="text-[0.9375rem] leading-tight font-medium">Operations brief</h2><p className="text-xs text-brand-ink">Written by rules from live data, {clock(b.at)}</p></div></header>
            <p className="thin mt-4 text-[1.375rem] leading-[1.28]">{whole(b.text)}</p>
            {causes.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs text-soft">Why loads run late today</h3>
                <ul className="mt-2 grid gap-2">{causes.map((c) => <li key={c.key} className="grid grid-cols-[1.5rem_minmax(0,1fr)_5.5rem] items-center text-[0.8125rem]"><span className="figure text-soft">{c.count}</span><span className="truncate">{c.key}</span><span aria-hidden className="h-[3px] rounded-full bg-tint-line"><span className="block h-full rounded-full bg-brand" style={{ width: `${(c.count / most) * 100}%` }} /></span></li>)}</ul>
              </div>
            )}
            <h3 className="mt-5 text-xs text-soft">{b.asks.length ? "Waits for your answer" : "Nothing waits for your answer"}</h3>
            <div className="mt-2 grid gap-2">{pickDifferent(b.asks, 2).map((p) => <ProposalCard key={p.id} proposal={p} compact />)}</div>
            {b.asks.length > 0 && <Button variant="ghost" className="mt-2 self-start text-brand-ink" onClick={() => dispatch(showDrawer("asks"))}>See all {badges?.agents ?? b.asks.length} questions</Button>}
            {b.auto.length > 0 && (
              <div className="mt-auto pt-4">
                <h3 className="text-xs text-soft">Done without you</h3>
                <ul className="mt-1.5 grid gap-1 text-[0.8125rem]">{b.auto.slice(0, 3).map((p) => <li key={p.id} className="flex justify-between gap-3"><span className="truncate">{p.title}</span><span className="figure shrink-0 text-soft">{when(p.decidedAt ?? p.createdAt)}</span></li>)}</ul>
              </div>
            )}
          </>
        )}
      </Load>
    </Panel>
  );
}
/** The hero already shows the first question of the Route Agent, so the others come first here. */
function pickDifferent(all: Proposal[], n: number) {
  const [, ...roads] = all.filter((p) => p.agent === "ROUTE");
  return [...all.filter((p) => p.agent !== "ROUTE"), ...roads].slice(0, n);
}

function NetworkMap({ moving }: { moving: number }) {
  const router = useRouter();
  const net = api.useNetworkQuery(undefined, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const { lines, marks, look } = useMemo(() => networkMap(net.data), [net.data]);
  if (net.error && !net.data) return <Failed error={net.error} retry={net.refetch} />;
  return (
    <MapView label="Live map" lines={lines} marks={marks} look={look} frame={net.data ? "all" : ""} className="h-full min-h-80" onPick={(id) => router.push(`/app/tracking?s=${id}`)}>
      <Link href="/app/tracking" className="ring-focus absolute top-3 left-3 flex h-9 items-center gap-2 rounded-full bg-sheet px-3.5 text-[0.8125rem] font-medium shadow-sm"><span aria-hidden className="size-2 rounded-full bg-good" />Live map<span className="font-normal text-soft">{plural(moving, "truck")} on the road</span></Link>
      <MapKey items={[["road", "Our roads"], ["jam", "Jam"]]} />
    </MapView>
  );
}

function Crew() {
  const board = api.useBoardQuery({});
  const now = useNow() || Date.parse(board.data?.from ?? "") || 0;
  const { data: asks } = api.useProposalsQuery({ kind: "DISPATCH", state: "WAITING", size: 20 });
  return (
    <Panel className="mt-4" title="Dispatch timeline" note="The next drivers to leave, and who is on the road." action={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/app/dispatch" />}>Open dispatch<ArrowUpRight /></Button>}>
      <Load q={board} rows={1}>
        {({ crew, queue }) => {
          const ghosts = (asks?.proposals ?? []).flatMap((p) => { const s = queue.find((x) => x.id === p.shipment); return s && p.driverId ? [{ driverId: p.driverId, shipment: s.id, start: s.leavesAt, end: s.eta ?? s.drop.to }] : []; });
          const soon = (c: (typeof crew)[number]) => Math.min(...c.blocks.filter((b) => b.state !== "DELIVERED").map((b) => Math.abs(Date.parse(b.start) - now)), ...ghosts.filter((g) => g.driverId === c.driverId).map((g) => Math.abs(Date.parse(g.start) - now)));
          const rows = [...crew].sort((a, b) => soon(a) - soon(b)).slice(0, 6);
          return <Card className="p-3"><Timeline crew={rows} from={viewFrom(now, 14)} hours={14} ghosts={ghosts} /></Card>;
        }}
      </Load>
    </Panel>
  );
}
