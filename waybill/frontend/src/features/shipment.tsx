"use client";

import { CalendarClock, Check, Copy, Ellipsis, FileText, Mail, PackageCheck, Phone, Send, Share2, Truck, UserRoundPen, UserRoundX, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { ProposalCard } from "@/components/agents/proposal";
import { ByAgent } from "@/components/agents/parts";
import { MapKey, type MapLine, type MapMark, MapView } from "@/components/map/map-view";
import { Brand, Card, Choices, Empty, Load, Pair, Panel, Person, PersonMark, Row, StateTag, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, FormDialog, otherError, SwitchField } from "@/components/shared/form";
import { Progress } from "@/components/shared/pieces";
import { lateness, ShipmentTag, WayStrip, wayOf, windowOf } from "@/components/shipment/parts";
import { History } from "@/components/shipment/history";
import { AssignPanel, Candidates } from "@/components/shipment/assign";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { act } from "@/lib/act";
import { bytes, count, degrees, km, mad, plural, share } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { CASE, PAPER, PAPER_STATE } from "@/lib/names";
import { clock, length, when } from "@/lib/time";
import type { Axles, Detour, ShipmentFile } from "@/lib/types";
import { api } from "@/store/api";

export function ShipmentPage({ id }: { id: string }) {
  const q = api.useShipmentQuery(id, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  return q.data ? <File file={q.data} /> : <Page crumbs={[{ name: "Shipments", href: "/app/shipments" }, { name: id }]} title={id}><Load q={q}>{() => null}</Load></Page>;
}

function File({ file }: { file: ShipmentFile }) {
  const s = file.shipment;
  const can = useCan();
  const over = s.state === "DELIVERED" || s.state === "CANCELLED";
  const moving = s.state === "MOVING";
  const { data: detour } = api.useDetourQuery(s.id, { skip: !moving || !!s.rerouted });
  const { data: asks } = api.useProposalsQuery({ q: `=${s.id}`, state: "ALL", size: 12 });
  const { data: cases } = api.useCasesQuery({ q: s.id, state: "ALL" });
  const waiting = asks?.proposals.filter((p) => p.state === "WAITING") ?? [];
  const past = asks?.proposals.filter((p) => p.state !== "WAITING" && p.state !== "GONE") ?? [];
  const mine = cases?.exceptions.filter((c) => c.shipment === s.id) ?? [];
  return (
    <Page
      crumbs={[{ name: "Shipments", href: "/app/shipments" }, { name: s.id }]}
      title={wayOf(s)}
      tag={<ShipmentTag shipment={s} />}
      note={`${s.id} for ${s.customer}, ${s.po}`}
      actions={can("load") && <Actions file={file} />}
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <Panel className="p-0! sm:p-0!">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 sm:grid-cols-4 sm:p-5">
              <Pair label="Pickup">{s.leftAt ? `left ${when(s.leftAt)}` : `leaves ${when(s.leavesAt)}`}</Pair>
              <Pair label="Delivery window">{windowOf(s.drop)}</Pair>
              <Pair label={s.doneAt ? "Delivered" : "Expected"} tone={s.lateMinutes > 0 ? "bad" : "good"}>{s.doneAt ? when(s.doneAt) : s.eta ? when(s.eta) : "after a driver is found"}{(s.doneAt || s.eta) && <span className="block font-normal">{lateness(s)}</span>}</Pair>
              <Pair label={moving ? "Now" : "Distance"}>{moving ? `${s.resting ? "resting" : `${s.speed} km/h`} near ${s.near}` : km(s.km)}</Pair>
            </dl>
            <WayMap file={file} detour={detour} />
            <div className="px-4 pt-1 pb-4 sm:px-5"><WayStrip shipment={s} legs={file.legs} detour={detour} /></div>
          </Panel>
          {(s.state === "OPEN" || (s.state === "PLANNED" && !s.driverId)) && <AssignPanel id={s.id} />}
          <LoadPlan file={file} />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Panel title="What happened" action={can("load") && <NoteButton id={s.id} />}><History items={file.history} /></Panel>
            <Panel title="Papers" action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/documents?q=${s.id}`} />}>All papers</Button>}>
              {file.papers.length ? (
                <ul className="grid gap-1.5">
                  {file.papers.map((p) => {
                    const body = <><FileText className="size-4 shrink-0 text-soft" aria-hidden /><span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{PAPER[p.kind] ?? p.kind}</span><span className="block truncate text-xs text-soft">{p.bytes ? bytes(p.bytes) : p.note || "not here yet"}</span></span>{p.state !== "READY" && <StateTag of={PAPER_STATE} value={p.state} />}</>;
                    return <li key={p.id} className="text-[0.8125rem]">{p.bytes ? <a href={`/api/papers/${p.id}/file`} target="_blank" rel="noreferrer" className="ring-focus flex items-center gap-3 rounded-xl bg-sheet px-3 py-2.5 hover:bg-muted">{body}</a> : <div className="flex items-center gap-3 rounded-xl bg-sheet px-3 py-2.5">{body}</div>}</li>;
                  })}
                </ul>
              ) : <p className="-mt-2 text-[0.8125rem] text-soft">No papers yet.</p>}
            </Panel>
          </div>
        </div>

        <div className="grid min-w-0 content-start gap-4">
          {(waiting.length > 0 || past.length > 0) && (
            <Panel tone="agent" title={<ByAgent>{waiting.length ? "The agents suggest" : "What the agents did"}</ByAgent>}>
              <div className="grid gap-2">{[...waiting, ...past].slice(0, 4).map((p) => <ProposalCard key={p.id} proposal={p} />)}</div>
            </Panel>
          )}
          {mine.map((c) => (
            <Panel key={c.id} title={<Link href={`/app/exceptions/${c.id}`} className="ring-focus rounded-sm hover:underline hover:underline-offset-4">{c.title}</Link>} action={<StateTag of={CASE} value={c.state} />}>
              <p className="-mt-2 text-[0.8125rem] text-soft">{c.summary}</p>
            </Panel>
          ))}
          <Panel title="Driver and truck">
            {s.driverId ? (
              <Card className="grid gap-3">
                <Link href={`/app/drivers/${s.driverId}`} className="ring-focus rounded-lg text-[0.8125rem]"><Person name={s.driver} sub={s.driverId} /></Link>
                <dl className="grid gap-0 border-t"><Row label="Truck"><Link href={`/app/vehicles/${s.vehicleId}`} className="underline underline-offset-4">{s.vehicleId}</Link></Row><Row label="Trailer">{s.trailer}</Row>{s.cold && <Row label="Fridge">{degrees(s.tempNow)}, set to {degrees(s.tempSet)}</Row>}</dl>
              </Card>
            ) : <p className="-mt-2 text-[0.8125rem] text-soft">Nobody has this load yet.</p>}
          </Panel>
          <Panel title="Load and price">
            <Card className="py-1"><dl><Row label="Goods">{s.goods}</Row><Row label="Size">{plural(s.pallets, "pallet")}, {count(s.kg)} kg</Row><Row label="Price">{mad(s.rate)}</Row><Row label="Our cost, estimated">{mad(s.cost)}</Row><Row label="Left over">{mad(s.rate - s.cost)}<span className="font-normal text-soft"> ({share(s.rate ? (s.rate - s.cost) / s.rate : 0)})</span></Row></dl></Card>
            {s.instructions && <p className="mt-3 rounded-xl bg-warn-soft p-3 text-[0.8125rem] text-warn-ink">{s.instructions}</p>}
          </Panel>
          <Panel title="Customer" action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/customers/${s.customerId}`} />}>Open</Button>}>
            <Card className="grid gap-3 text-[0.8125rem]">
              <span className="flex items-center gap-2.5 font-medium"><Brand name={s.customer} color={s.color} />{s.customer}</span>
              {file.contacts.slice(0, 2).map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 border-t pt-3"><PersonMark name={c.name} className="size-8" /><span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{c.name}</span><span className="block truncate text-xs text-soft">{c.job}</span></span><a className="ring-focus rounded-full p-1.5 text-soft hover:text-ink" href={`tel:${c.phone.replaceAll(" ", "")}`} aria-label={`Call ${c.name}`}><Phone className="size-4" /></a><a className="ring-focus rounded-full p-1.5 text-soft hover:text-ink" href={`mailto:${c.email}`} aria-label={`Write to ${c.name}`}><Mail className="size-4" /></a></div>
              ))}
            </Card>
          </Panel>
          {file.links.length > 0 && <Links file={file} over={over} />}
        </div>
      </div>
    </Page>
  );
}

function WayMap({ file, detour }: { file: ShipmentFile; detour?: Detour }) {
  const s = file.shipment;
  const { lines, marks, look } = useMemo(() => {
    const l: MapLine[] = [];
    if (file.line.length > 1) l.push({ id: "done", kind: "done", points: file.line });
    if (file.ahead.length > 1) l.push({ id: "ahead", kind: s.state === "DELIVERED" ? "done" : "ahead", points: file.ahead });
    file.jams.forEach((points, i) => l.push({ id: `jam${i}`, kind: "jam", points }));
    if (detour?.found) l.push({ id: "better", kind: "better", points: detour.line });
    const m: MapMark[] = [
      { id: "from", kind: "from", at: s.pickup, name: `Pickup: ${s.pickup.name}, ${s.pickup.city}`, text: s.pickup.city },
      { id: "to", kind: "to", at: s.drop, name: `Delivery: ${s.drop.name}, ${s.drop.city}`, text: s.drop.city },
    ];
    if (s.state === "MOVING") m.push({ id: "truck", kind: s.cold ? "cold" : "truck", at: s, tone: s.risk === "LATE" ? "bad" : s.risk === "RISK" ? "warn" : "ink", name: `The truck, near ${s.near}` });
    return { lines: l, marks: m, look: [...file.line, ...file.ahead, s.pickup, s.drop, ...(detour?.found ? detour.line : [])] };
  }, [file, s, detour]);
  const key: [MapLine["kind"], string][] = [["done", s.state === "DELIVERED" ? "Way" : "Behind"], ...(s.state === "DELIVERED" ? [] : [["ahead", "Ahead"] as [MapLine["kind"], string]]), ...(file.jams.length ? [["jam", "Jam"] as [MapLine["kind"], string]] : []), ...(detour?.found ? [["better", `Over ${detour.via}`] as [MapLine["kind"], string]] : [])];
  return <MapView label={`Map of the way from ${s.pickup.city} to ${s.drop.city}`} lines={lines} marks={marks} look={look} frame={detour?.found ? "with" : "way"} pad={{ top: 48, right: 96, bottom: 76, left: 60 }} className="h-88 rounded-none"><MapKey items={key} /></MapView>;
}

function LoadPlan({ file }: { file: ShipmentFile }) {
  const { shipment: s, pallets, axles } = file;
  const [picked, setPicked] = useState(0);
  const p = pallets.find((x) => x.slot === picked);
  const slots = Array.from({ length: 26 }, (_, i) => pallets.find((x) => x.slot === i + 1) ?? i + 1);
  if (!pallets.length) return null;
  return (
    <Panel title="Load plan" note={`${plural(s.pallets, "pallet")} on 26 places. The first one in stands behind the cab.`}>
      <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <TruckView label={`The open trailer with ${s.pallets} pallets`} view="load" pallets={pallets} picked={picked} cold={s.cold} className="h-72" />
        <div>
          <ul aria-label="Places on the trailer" className="grid auto-cols-fr grid-flow-col grid-rows-2 gap-1">
            {slots.map((x) => typeof x === "number"
              ? <li key={x} className="grid aspect-square place-items-center rounded-md border border-dashed border-input text-[0.625rem] text-soft"><span className="sr-only">Place {x} is empty</span></li>
              : <li key={x.slot}><button type="button" aria-pressed={picked === x.slot} aria-label={`Pallet ${x.code}, ${x.kg} kg${x.priority ? ", unload first" : ""}`} onClick={() => setPicked(picked === x.slot ? 0 : x.slot)} className={cn("ring-focus figure grid aspect-square w-full place-items-center rounded-md text-[0.625rem]", picked === x.slot ? "bg-lime text-lime-ink" : x.priority ? "bg-brand text-white" : "bg-sheet hover:bg-well")}>{x.slot}</button></li>)}
          </ul>
          <p aria-live="polite" className="mt-2 min-h-5 text-[0.8125rem] text-soft">{p ? <><span className="font-medium text-ink">{p.code}</span>, {count(p.kg)} kg{p.priority && ", unload first"}</> : `${pallets.some((x) => x.priority) ? "Violet pallets go out first. " : ""}Pick a place to see its pallet.`}</p>
          <AxleBars axles={axles} className="mt-3" />
        </div>
      </div>
    </Panel>
  );
}
export function AxleBars({ axles: a, className }: { axles: Axles; className?: string }) {
  if (!a.gross) return null;
  const rows: [string, number, number][] = [["Front axle", a.steer, a.steerMax], ["Drive axle", a.drive, a.driveMax], ["Trailer axles", a.trailer, a.trailerMax], ["Whole truck", a.gross, a.grossMax]];
  return <ul className={cn("grid gap-2.5 text-[0.8125rem]", className)}>{rows.map(([name, now, most]) => <li key={name}><span className="flex justify-between"><span className="text-soft">{name}</span><span className={cn("figure", now > most && "font-medium text-bad-ink")}>{(now / 1000).toFixed(1)} of {(most / 1000).toFixed(1)} t{now > most && ", too heavy"}</span></span><Progress className="mt-1" value={now / most} tone={now > most ? "bad" : now / most > 0.94 ? "warn" : "dark"} /></li>)}</ul>;
}

function NoteButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return <><Button variant="outline" size="sm" onClick={() => setOpen(true)}>Write a note</Button>{open && <NoteDialog id={id} onClose={() => setOpen(false)} />}</>;
}
function NoteDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const [add, { isLoading, error }] = api.useAddNoteMutation();
  return <FormDialog open onClose={onClose} title="Write a note" note={`Everybody on your team sees it on ${id}.`} submit="Save note" busy={isLoading} error={otherError(error, ["text"])} onSubmit={async () => { if (await act(add({ id, text }), "Note saved")) onClose(); }}><AreaField label="Note" autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} error={errorOf(error, "text")} /></FormDialog>;
}

function Actions({ file }: { file: ShipmentFile }) {
  const s = file.shipment;
  const [open, setOpen] = useState<"" | "share" | "cancel" | "free" | "window" | "leave" | "done" | "other">("");
  const [change, { isLoading }] = api.useSetStateMutation();
  const [assign, { isLoading: freeing }] = api.useAssignMutation();
  const close = () => setOpen("");
  const before = s.state === "OPEN" || s.state === "PLANNED";
  const go = async (state: string, done: string) => {
    await act(change({ id: s.id, state, note: "" }), done);
    close();
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen("share")}><Share2 />Share</Button>
      {(before || s.state === "LOADING" || s.state === "MOVING") && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More for this shipment" />}><Ellipsis /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => setOpen("window")}><CalendarClock />Move the delivery window</DropdownMenuItem>
            {(s.state === "PLANNED" || s.state === "LOADING") && <DropdownMenuItem onClick={() => setOpen("leave")}><Truck />Mark as left</DropdownMenuItem>}
            {s.state === "MOVING" && <DropdownMenuItem onClick={() => setOpen("done")}><PackageCheck />Mark as delivered</DropdownMenuItem>}
            {s.state === "PLANNED" && <DropdownMenuItem onClick={() => setOpen("other")}><UserRoundPen />Give to another driver</DropdownMenuItem>}
            {s.state === "PLANNED" && s.driverId && <DropdownMenuItem onClick={() => setOpen("free")}><UserRoundX />Take the driver off</DropdownMenuItem>}
            {before && <DropdownMenuItem variant="destructive" onClick={() => setOpen("cancel")}><X />Cancel the shipment</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {open === "share" && <ShareDialog file={file} onClose={close} />}
      {open === "window" && <WindowDialog file={file} onClose={close} />}
      <Confirm open={open === "cancel"} onClose={close} title={`Cancel ${s.id}?`} action="Cancel the shipment" busy={isLoading} onConfirm={() => go("CANCELLED", `${s.id} is cancelled`)}>The driver gets free again, and the customer still has to be told. A cancelled shipment stays in the list.</Confirm>
      <Confirm calm open={open === "leave"} onClose={close} title={`Has ${s.id} left?`} action="Yes, it left" busy={isLoading} onConfirm={() => go("MOVING", `${s.id} is on the road`)}>The arrival is worked out from this moment on.</Confirm>
      <Confirm calm open={open === "done"} onClose={close} title={`Is ${s.id} delivered?`} action="Yes, delivered" busy={isLoading} onConfirm={() => go("DELIVERED", `${s.id} is delivered`)}>Do this when the driver told you by phone. Normally the truck reports it on its own.</Confirm>
      <Confirm open={open === "free"} onClose={close} title={`Take ${s.driver} off?`} action="Take off" busy={freeing} onConfirm={async () => { await act(assign({ id: s.id, driverId: "" }), `${s.id} needs a new driver`); close(); }}>{s.id} goes back to the loads without a driver.</Confirm>
      {open === "other" && (
        <Dialog open onOpenChange={(o) => !o && close()}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader><DialogTitle className="text-lg font-semibold">Give {s.id} to another driver</DialogTitle><DialogDescription>Now it is with {s.driver}.</DialogDescription></DialogHeader>
            <div className="rounded-2xl bg-tint p-2.5"><Candidates id={s.id} most={6} onDone={close} /></div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

const HOURS = [{ value: "24", label: "One day" }, { value: "72", label: "Three days" }, { value: "168", label: "One week" }];
function ShareDialog({ file, onClose }: { file: ShipmentFile; onClose: () => void }) {
  const [hours, setHours] = useState("72");
  const [driver, setDriver] = useState(false);
  const [link, setLink] = useState("");
  const [shareIt, { isLoading, error }] = api.useShareMutation();
  return (
    <FormDialog
      open
      onClose={onClose}
      title={link ? "The link is ready" : "Share where the load is"}
      note={link ? "Whoever has it sees the map and the arrival, and no prices." : "Makes a link for people without an account, like the warehouse that waits."}
      submit={link ? "Done" : "Make a link"}
      last={!!link}
      busy={isLoading}
      error={otherError(error, [])}
      onSubmit={async () => {
        if (link) return onClose();
        const made = await shareIt({ id: file.shipment.id, hours: Number(hours), driver });
        if (made.data) setLink(`${window.location.origin}${made.data.path}`);
      }}
    >
      {link ? <CopyLine text={link} /> : <><div><p className="mb-1.5 text-sm font-medium">Works for</p><Choices label="Works for" value={hours} onChange={setHours} options={HOURS} /></div><SwitchField label="Show the driver’s name" hint="Off by default." checked={driver} onChange={setDriver} /></>}
    </FormDialog>
  );
}
export function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <div className="flex items-center gap-2 rounded-xl bg-panel p-1.5 pl-3"><a href={text} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[0.8125rem] underline underline-offset-4">{text}</a><Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true))}>{done ? <Check /> : <Copy />}{done ? "Copied" : "Copy"}</Button></div>;
}
function Links({ file, over }: { file: ShipmentFile; over: boolean }) {
  const [stop] = api.useStopSharingMutation();
  const can = useCan();
  return (
    <Panel title="Shared links" note={over ? "They end on their own." : undefined}>
      <ul className="grid gap-1.5">{file.links.map((l) => <li key={l.token} className="flex items-center gap-2 rounded-xl bg-sheet py-2 pr-1.5 pl-3 text-[0.8125rem]"><Send className="size-4 text-soft" aria-hidden /><a href={l.path} target="_blank" rel="noreferrer" className="flex-1 underline underline-offset-4">Open the page</a><span className="text-xs text-soft">until {when(l.expiresAt)}</span>{can("load") && <Button variant="ghost" size="sm" onClick={() => act(stop(l.token), "This link no longer works")}>Stop</Button>}</li>)}</ul>
    </Panel>
  );
}

function WindowDialog({ file, onClose }: { file: ShipmentFile; onClose: () => void }) {
  const s = file.shipment;
  const q = api.useSlotsQuery(s.id);
  const [rebook, { isLoading, error }] = api.useRebookMutation();
  const [picked, setPicked] = useState("");
  const slot = q.data?.slots.find((x) => x.from === picked);
  return (
    <FormDialog open onClose={onClose} title="Move the delivery window" note={`${s.drop.name} in ${s.drop.city} has these times free. Now it is ${windowOf(s.drop)}.`} submit="Take this window" busy={isLoading} error={otherError(error, [])} onSubmit={async () => { if (slot && (await act(rebook({ id: s.id, from: slot.from, to: slot.to, reason: "Moved by hand" }), `New window: ${when(slot.from)} to ${clock(slot.to)}`))) onClose(); }}>
      <Load q={q} rows={1}>
        {({ slots }) => slots.length ? (
          <div role="radiogroup" aria-label="Free windows" className="grid gap-1.5">
            {slots.map((x) => <button key={x.from} type="button" role="radio" aria-checked={picked === x.from} onClick={() => setPicked(x.from)} className={cn("ring-focus flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm", picked === x.from ? "border-tint-line bg-tint" : "hover:bg-muted")}><span className="figure font-medium">{when(x.from)} to {clock(x.to)}</span>{x.fits ? <Tag tone="good">truck makes it</Tag> : <Tag tone="warn">too early</Tag>}</button>)}
          </div>
        ) : <Empty title="No free time">The warehouse has nothing free in the next days.</Empty>}
      </Load>
      {s.eta && <p className="text-xs text-soft">The truck is expected {when(s.eta)}, {s.lateMinutes > 0 ? `${length(s.lateMinutes)} after the window` : "inside the window"}.</p>}
    </FormDialog>
  );
}
