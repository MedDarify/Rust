"use client";

import { ChevronLeft, ChevronRight, Plus, Wand2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { Timeline, TimelineKey, viewFrom } from "@/components/dispatch/timeline";
import { MapKey, type MapLine, type MapMark, MapView } from "@/components/map/map-view";
import { networkMap } from "@/components/map/network";
import { Card, Choices, Empty, Load, Panel, SearchField, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Candidates } from "@/components/shipment/assign";
import { ShipmentCard, wayOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, km, plural, tons } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { clock, dayLong, HOUR, when } from "@/lib/time";
import type { CrewRow, Shipment } from "@/lib/types";
import { api } from "@/store/api";

type Queue = "open" | "trouble" | "cold";
export function Dispatch() {
  const can = useCan();
  const [tab, setTab] = useParam<Queue>("queue", "open", ["open", "trouble", "cold"]);
  const [picked, setPicked] = useParam("s", "");
  const board = api.useBoardQuery({});
  const trouble = api.useShipmentsQuery({ state: "TROUBLE", size: 50 });
  const asks = api.useProposalsQuery({ kind: "DISPATCH", state: "WAITING", size: 40 });
  const queue = board.data?.queue ?? [];
  const lists: Record<Queue, Shipment[]> = { open: queue, trouble: trouble.data?.shipments ?? [], cold: queue.filter((s) => s.cold) };
  const list = lists[tab];
  const shipment = [...queue, ...lists.trouble].find((s) => s.id === picked) ?? list[0];
  return (
    <Page crumbs={[{ name: "Operations" }, { name: "Dispatch" }]} title="Dispatch" watch actions={can("load") && <><AutoAssign /><Button nativeButton={false} render={<Link href="/app/shipments/new" />}><Plus />New shipment</Button></>}>
      <Load q={board}>
        {({ crew }) => (
          <>
            <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[18rem_minmax(0,1fr)_21rem]">
              <Panel title="Queue" note={`${plural(queue.length, "load")} without a driver`} className="flex flex-col lg:row-span-3 2xl:row-span-2">
                <Choices label="Show" value={tab} onChange={(v) => { setTab(v); }} className="mb-3 bg-well" options={[{ value: "open", label: "Open", count: lists.open.length }, { value: "trouble", label: "Trouble", count: lists.trouble.length }, { value: "cold", label: "Cold", count: lists.cold.length }]} />
                <div className="relative min-h-96 flex-1"><div className="quiet-scroll absolute inset-0 -mx-1.5 grid content-start gap-2 overflow-y-auto px-1.5">
                  {list.map((s) => (
                    <ShipmentCard key={s.id} shipment={s} on={shipment?.id === s.id} onPick={() => setPicked(s.id)}>
                      <p className="mt-2 flex justify-between gap-2 text-xs text-soft"><span>{plural(s.pallets, "pallet")}, {tons(s.kg)}</span><span className={asks.data?.proposals.some((p) => p.shipment === s.id) ? "text-brand-ink" : ""}>{s.driver || (asks.data?.proposals.some((p) => p.shipment === s.id) ? "agent has an idea" : "no driver")}</span></p>
                    </ShipmentCard>
                  ))}
                  {!list.length && <Empty title={tab === "open" ? "Every load has a driver" : "Nothing here"} />}
                </div></div>
              </Panel>
              <DispatchMap shipment={shipment} crew={crew} />
              <div className="min-w-0 2xl:row-span-2">
                <Panel tone="agent" title={<ByAgent>Dispatch Agent</ByAgent>} action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/app/agents/dispatch" />}>Settings</Button>}>
                  <Load q={asks} rows={1}>
                    {({ proposals }) => (
                      <div className="grid gap-2 lg:max-2xl:grid-cols-2">
                        {[...proposals].sort((a, b) => Number(b.shipment === shipment?.id) - Number(a.shipment === shipment?.id)).slice(0, 5).map((p) => <ProposalCard key={p.id} proposal={p} compact />)}
                        {!proposals.length && <p className="text-[0.8125rem] text-soft">No open question. Every load that has a fitting driver is planned.</p>}
                      </div>
                    )}
                  </Load>
                </Panel>
              </div>
              {shipment && (shipment.state === "OPEN" || shipment.state === "PLANNED") && (
                <Panel className="lg:col-start-2" title={`Drivers for ${shipment.id}`} note={`${wayOf(shipment)}, leaves ${when(shipment.leavesAt)}, ${km(shipment.km)}`}><Candidates id={shipment.id} most={3} /></Panel>
              )}
            </div>
            <Board first={crew} />
          </>
        )}
      </Load>
    </Page>
  );
}

function DispatchMap({ shipment: s, crew }: { shipment?: Shipment; crew: CrewRow[] }) {
  const { data: net } = api.useNetworkQuery(undefined, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const { data: file } = api.useShipmentQuery(s?.id ?? "", { skip: !s });
  const [, setPicked] = useParam("s", "");
  const view = useMemo(() => {
    const base = networkMap(net);
    const lines: MapLine[] = [...base.lines];
    const marks: MapMark[] = [...base.marks];
    if (s && file?.shipment.id === s.id) {
      lines.push({ id: "way", kind: "better", points: [...file.line, ...file.ahead] });
      marks.push({ id: "from", kind: "from", tone: "brand", at: s.pickup, name: `Pickup in ${s.pickup.city}`, text: s.pickup.city }, { id: "to", kind: "to", tone: "brand", at: s.drop, name: `Delivery in ${s.drop.city}`, text: s.drop.city });
    }
    return { lines, marks, look: file && s ? [...file.line, ...file.ahead, s.pickup, s.drop] : base.look };
  }, [net, file, s]);
  const ready = crew.filter((c) => c.state === "READY").length;
  return (
    <MapView label="Map with the picked load" lines={view.lines} marks={view.marks} look={view.look} frame={file && s ? s.id : net ? "all" : ""} picked={s?.id} onPick={(id) => id.startsWith("WB-") && setPicked(id)} className="h-[27rem]">
      <p className="absolute top-3 left-3 flex flex-wrap gap-1.5 text-[0.8125rem]"><Tag tone="dark" className="h-8 px-3">{plural(net?.trucks.length ?? 0, "truck")} on the road</Tag><Tag className="h-8 bg-sheet px-3 text-ink">{plural(ready, "driver")} ready</Tag></p>
      <MapKey items={[["better", s ? s.id : "Picked load"], ["road", "Our roads"], ["jam", "Jam"]]} />
    </MapView>
  );
}

const PAGE = 12;
const HOURS = 24;
function Board({ first }: { first: CrewRow[] }) {
  const now = useNow();
  const [off, setOff] = useState(0);
  const [q, setQ] = useState("");
  const [who, setWho] = useState<"busy" | "ready" | "all">("busy");
  const [page, setPage] = useState(0);
  // The board of the server is one day long; another day is another question.
  const other = api.useBoardQuery({ page: off }, { skip: off === 0 });
  const crew = off === 0 ? first : (other.data?.crew ?? []);
  const { data: asks } = api.useProposalsQuery({ kind: "DISPATCH", state: "WAITING", size: 40 });
  const { data: open } = api.useShipmentsQuery({ state: "OPEN", size: 60 });
  const base = now || (first[0]?.freeAt ? Date.parse(first[0].freeAt) : 0);
  const from = viewFrom(base, 12) + off * 24 * HOUR;
  const to = from + HOURS * HOUR;
  const ghosts = (asks?.proposals ?? []).flatMap((p) => { const s = open?.shipments.find((x) => x.id === p.shipment); return s && p.driverId ? [{ driverId: p.driverId, shipment: s.id, start: s.leavesAt, end: s.eta ?? s.drop.to }] : []; });
  const busy = (c: CrewRow) => c.blocks.some((b) => b.state !== "DELIVERED" && Date.parse(b.end) > from && Date.parse(b.start) < to) || ghosts.some((g) => g.driverId === c.driverId);
  const start = (c: CrewRow) => Math.min(...c.blocks.filter((b) => b.state !== "DELIVERED").map((b) => Date.parse(b.start)), ...ghosts.filter((g) => g.driverId === c.driverId).map((g) => Date.parse(g.start)), Infinity);
  const word = q.trim().toLowerCase();
  const rows = crew.filter((c) => (who === "all" || (who === "busy" ? busy(c) : c.state === "READY" && !busy(c))) && (!word || `${c.driver} ${c.vehicle} ${c.city} ${c.home}`.toLowerCase().includes(word))).sort((a, b) => start(a) - start(b) || a.driver.localeCompare(b.driver));
  const last = Math.max(0, Math.ceil(rows.length / PAGE) - 1);
  const at = Math.min(page, last);
  const day = (n: number) => { setOff(n); setPage(0); };
  return (
    <Panel className="mt-4" title="Driver timeline" note={`From ${dayLong(from)}, ${clock(from)}`} action={<div className="flex items-center gap-1"><Button variant="outline" size="icon-sm" aria-label="One day back" onClick={() => day(off - 1)} disabled={off <= -2}><ChevronLeft /></Button><Button variant="outline" size="sm" onClick={() => day(0)} disabled={off === 0}>Now</Button><Button variant="outline" size="icon-sm" aria-label="One day on" onClick={() => day(off + 1)} disabled={off >= 3}><ChevronRight /></Button></div>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Choices label="Drivers" value={who} onChange={(v) => { setWho(v); setPage(0); }} className="bg-well" options={[{ value: "busy", label: "With a load", count: crew.filter(busy).length }, { value: "ready", label: "Free", count: crew.filter((c) => c.state === "READY" && !busy(c)).length }, { value: "all", label: "All", count: crew.length }]} />
        <SearchField label="Driver, truck or town" value={q} onChange={(v) => { setQ(v); setPage(0); }} className="w-60 [&_input]:bg-sheet" />
        <TimelineKey className="lg:ml-auto" />
      </div>
      <Card className="p-3">{rows.length ? <Timeline crew={rows.slice(at * PAGE, at * PAGE + PAGE)} from={from} hours={HOURS} every={3} ghosts={ghosts} /> : <p className="py-8 text-center text-[0.8125rem] text-soft">No driver fits here.</p>}</Card>
      {last > 0 && <div className="mt-3 flex items-center justify-between text-[0.8125rem] text-soft"><span>{at * PAGE + 1} to {Math.min(rows.length, at * PAGE + PAGE)} of {rows.length}</span><span className="flex gap-1.5"><Button variant="outline" size="sm" disabled={at === 0} onClick={() => setPage(at - 1)}>Back</Button><Button variant="outline" size="sm" disabled={at === last} onClick={() => setPage(at + 1)}>Next</Button></span></div>}
    </Panel>
  );
}

/** Says yes to every idea of the Dispatch Agent at once. */
function AutoAssign() {
  const { data } = api.useProposalsQuery({ kind: "DISPATCH", state: "WAITING", size: 40 });
  const [decide] = api.useDecideMutation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const good = data?.proposals.filter((p) => p.capability === "dispatch.assign") ?? [];
  if (!good.length) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><Wand2 />Assign {count(good.length)}</Button>
      <Confirm
        calm
        open={open}
        onClose={() => setOpen(false)}
        title={`Give ${plural(good.length, "load")} to the suggested drivers?`}
        action="Yes, assign them"
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          let done = 0;
          for (const p of good) if (await act(decide({ id: p.id, yes: true }))) done += 1;
          setBusy(false);
          setOpen(false);
          if (done) toast.success(`${plural(done, "load")} assigned`);
        }}
      >
        Each one is the best fit the Dispatch Agent found. You can still change every load later.
      </Confirm>
    </>
  );
}
