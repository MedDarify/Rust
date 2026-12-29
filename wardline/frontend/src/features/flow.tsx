"use client";

import { ArrowRight, GripVertical } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { cn } from "cn";
import { Choices, Empty, Load, PageHead, Panel } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, percent } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { BEDS, VISITS } from "@/lib/names";
import { ago, clock, length, today } from "@/lib/time";
import type { Bed, BedStatus, Visit, VisitStatus, Ward } from "@/lib/types";
import { useStoreState } from "@/store";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { BedSheet } from "./bed-sheet";
import { VisitSheet } from "./visit-sheet";

export function FlowPage() {
  const [tab, setTab] = useParam<"visits" | "beds">("tab", "visits", ["visits", "beds"]);
  return (
    <>
      <PageHead title="Patient flow" note={tab === "visits" ? "Everyone who is in the building today. Drag a card to the next step, or use its button." : "Every bed of every ward. Pick one to admit, plan or discharge."}>
        <Choices label="View" value={tab} onChange={setTab} options={[{ value: "visits", label: "Today’s visits" }, { value: "beds", label: "Beds" }]} />
      </PageHead>
      {tab === "visits" ? <Board /> : <BedMap />}
    </>
  );
}

/*
 * The board follows the structure of "Avara Kanban Board" on 21st.dev (columns with a count,
 * a grip on each card, drag or keyboard), written new for this app and without its libraries.
 */
const COLUMNS: { status: VisitStatus; name: string }[] = [
  { status: "CHECKED_IN", name: "Waiting" },
  { status: "IN_VISIT", name: "With the doctor" },
  { status: "DIAGNOSTICS", name: "Diagnostics" },
  { status: "CHECKOUT", name: "Checkout" },
  { status: "DONE", name: "Done" },
];
const FORWARD: Partial<Record<VisitStatus, VisitStatus>> = { BOOKED: "CHECKED_IN", CONFIRMED: "CHECKED_IN", CHECKED_IN: "IN_VISIT", IN_VISIT: "CHECKOUT", DIAGNOSTICS: "CHECKOUT", CHECKOUT: "DONE" };
const since = (v: Visit) => ({ CHECKED_IN: v.checkedInAt, IN_VISIT: v.visitAt, DIAGNOSTICS: v.diagnosticsAt, CHECKOUT: v.checkoutAt, DONE: v.doneAt })[v.status as string] ?? null;
/** Minutes after which a step takes longer than it should. */
const SLOW: Partial<Record<VisitStatus, number>> = { CHECKED_IN: 25, DIAGNOSTICS: 60, CHECKOUT: 15 };

function Board() {
  const location = useStoreState((s) => s.ui.location);
  const day = today();
  const query = { from: day, to: day, locationId: location };
  const q = api.useVisitsQuery(query, POLL);
  const [set] = api.useSetVisitStatusMutation();
  const can = useCan();
  const edit = can("flow", "edit") || can("schedule", "edit");
  const [dragged, setDragged] = useState<Visit | null>(null);
  const [over, setOver] = useState<VisitStatus | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const move = (v: Visit, status: VisitStatus) => act(set({ id: v.id, status, board: query }));
  return (
    <Load q={q}>
      {(list) => {
        const open = list.find((v) => v.id === openId);
        const soon = list.filter((v) => v.status === "BOOKED" || v.status === "CONFIRMED").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        return (
          <div className="grid gap-4 lg:gap-5">
            <div className="-mx-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:px-0">
              <div className="grid min-w-max auto-cols-[16rem] grid-flow-col gap-3 xl:min-w-0 xl:auto-cols-fr">
                {COLUMNS.map((c) => {
                  const cards = list.filter((v) => v.status === c.status).sort((a, b) => (c.status === "DONE" ? (since(b) ?? "").localeCompare(since(a) ?? "") : (since(a) ?? "").localeCompare(since(b) ?? "")));
                  const allowed = !!dragged?.next.includes(c.status);
                  return (
                    <section
                      key={c.status}
                      aria-label={`${c.name}, ${cards.length}`}
                      onDragOver={(e) => {
                        if (!allowed) return;
                        e.preventDefault();
                        setOver(c.status);
                      }}
                      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragged && allowed) void move(dragged, c.status);
                        setDragged(null);
                        setOver(null);
                      }}
                      className={cn("flex min-h-80 flex-col rounded-2xl bg-sheet/60 p-2 ring-1 ring-line transition-[opacity,box-shadow] ring-inset", dragged && !allowed && dragged.status !== c.status && "opacity-45", allowed && "ring-2 ring-brand-line", over === c.status && allowed && "bg-brand-soft ring-brand")}
                    >
                      <header className="flex items-center justify-between px-2 py-2"><h2 className="text-sm font-semibold">{c.name}</h2><span className="figure grid h-6 min-w-6 place-items-center rounded-full bg-well px-1.5 text-xs font-medium">{cards.length}</span></header>
                      <ul className="grid max-h-[32rem] content-start gap-2 overflow-y-auto p-0.5">
                        <AnimatePresence initial={false}>
                          {cards.slice(0, c.status === "DONE" ? 12 : 60).map((v) => <Card key={v.id} v={v} edit={edit} dragging={dragged?.id === v.id} onDrag={setDragged} onOpen={() => setOpenId(v.id)} onNext={(s) => void move(v, s)} />)}
                        </AnimatePresence>
                        {cards.length === 0 && <li className="px-2 py-6 text-center text-xs text-soft">{c.status === "CHECKED_IN" ? "Nobody is waiting" : "Empty"}</li>}
                        {c.status === "DONE" && cards.length > 12 && <li className="py-2 text-center text-xs text-soft">and {cards.length - 12} earlier today</li>}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </div>
            <Panel title="Next to arrive" note={`${count(soon.length)} still to come today`}>
              {soon.length ? (
                <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                  {soon.slice(0, 8).map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted p-3 text-sm">
                      <button type="button" onClick={() => setOpenId(v.id)} className="ring-focus min-w-0 rounded-md text-left"><span className="block truncate font-medium">{v.patient}</span><span className="block truncate text-xs text-soft">{clock(v.startsAt)}, {v.doctor}</span></button>
                      {edit && <Button variant="outline" onClick={() => void act(set({ id: v.id, status: "CHECKED_IN", board: query }), `${v.patient} is checked in`)}>Check in</Button>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-soft">Nobody else is booked for today.</p>}
            </Panel>
            {open && <VisitSheet visit={open} onClose={() => setOpenId(null)} />}
          </div>
        );
      }}
    </Load>
  );
}

function Card({ v, edit, dragging, onDrag, onOpen, onNext }: { v: Visit; edit: boolean; dragging: boolean; onDrag: (v: Visit | null) => void; onOpen: () => void; onNext: (s: VisitStatus) => void }) {
  const now = useNow();
  const at = since(v);
  const spent = at && now ? Math.max(0, now - Date.parse(at)) : 0;
  const slow = (SLOW[v.status] ?? Infinity) * 60_000 < spent;
  const next = FORWARD[v.status];
  const movable = edit && v.next.length > 0;
  return (
    <motion.li layout="position" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: dragging ? 0.4 : 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.18 }}>
      <div
        draggable={movable}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", v.patient);
          onDrag(v);
        }}
        onDragEnd={() => onDrag(null)}
        className={cn("lift rounded-xl bg-sheet p-3 text-sm", movable && "cursor-grab active:cursor-grabbing")}
      >
        <div className="flex items-start gap-1.5">
          <button type="button" onClick={onOpen} className="ring-focus min-w-0 flex-1 rounded-md text-left"><span className="block truncate font-semibold">{v.patient}</span><span className="block truncate text-xs text-soft">{v.kind}, {v.room}</span></button>
          {movable && <GripVertical className="mt-0.5 size-4 shrink-0 text-quiet" aria-hidden />}
        </div>
        <div className="mt-2.5 flex min-h-7 items-center justify-between gap-2">
          <span className={cn("figure text-xs", slow ? "font-medium text-bad-ink" : "text-soft")}>{v.status === "DONE" ? (at ? ago(at, now || undefined) : "") : at ? `${length(spent)}${slow ? ", too long" : ""}` : ""}</span>
          {movable && next && v.next.includes(next) && <Button size="sm" variant="secondary" aria-label={`${VISITS[next].act}: ${v.patient}`} onClick={() => onNext(next)}>{VISITS[next].name}<ArrowRight /></Button>}
        </div>
      </div>
    </motion.li>
  );
}

const ORDER: BedStatus[] = ["OCCUPIED", "RESERVED", "CLEANING", "MAINTENANCE", "AVAILABLE"];

function BedMap() {
  const location = useStoreState((s) => s.ui.location);
  const q = api.useBedsQuery(undefined, POLL);
  const [openId, setOpenId] = useState<string | null>(null);
  const [only, setOnly] = useState<BedStatus | null>(null);
  return (
    <Load q={q}>
      {(all) => {
        const wards = location ? all.filter((w) => w.locationId === location) : all;
        const beds = wards.flatMap((w) => w.beds);
        if (!beds.length) return <Empty title="No beds here" className="bg-sheet">{all.length ? "This location has no wards. Pick another one at the top." : "An admin can add wards in the settings."}</Empty>;
        const ward = all.find((w) => w.beds.some((b) => b.id === openId));
        const bed = ward?.beds.find((b) => b.id === openId);
        return (
          <>
            <ul className="mb-4 flex flex-wrap gap-2">
              {ORDER.map((s) => (
                <li key={s}><button type="button" aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)} className={cn("ring-focus lift flex h-10 items-center gap-2 rounded-full px-4 text-sm", only === s ? "bg-bar text-white" : "bg-sheet")}><span aria-hidden className={cn("size-2.5 rounded-full", BEDS[s].dot)} />{BEDS[s].name}<span className="figure font-semibold">{beds.filter((b) => b.status === s).length}</span></button></li>
              ))}
            </ul>
            <div className="grid gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-3">{wards.map((w) => <WardCard key={w.id} w={w} only={only} onOpen={setOpenId} />)}</div>
            {ward && bed && <BedSheet key={bed.id} ward={ward} bed={bed} onClose={() => setOpenId(null)} />}
          </>
        );
      }}
    </Load>
  );
}

function WardCard({ w, only, onOpen }: { w: Ward; only: BedStatus | null; onOpen: (id: string) => void }) {
  const now = useNow();
  const taken = w.beds.filter((b) => b.status === "OCCUPIED").length;
  const leaving = w.beds.filter((b) => b.stay && now && Date.parse(b.stay.expectedOutAt) - now < 6 * 3_600_000).length;
  const say = (b: Bed) => `Bed ${b.label}, ${BEDS[b.status].name.toLowerCase()}${b.stay ? `, ${b.stay.patient}` : ""}`;
  return (
    <Panel title={w.name} note={`${w.department}, ${w.location}`} action={<span className="numeral text-xl">{Math.round(percent(taken, w.beds.length))}%</span>}>
      <ul className="grid grid-cols-6 gap-1.5">
        {w.beds.map((b) => (
          <li key={b.id}>
            <button type="button" title={say(b)} aria-label={say(b)} onClick={() => onOpen(b.id)} className={cn("ring-focus figure relative grid aspect-square w-full place-items-center rounded-lg text-xs font-medium transition-[transform,opacity] hover:scale-105", BEDS[b.status].look, only && only !== b.status && "opacity-20")}>
              {b.label.split("-").at(-1)}
              {b.stay?.step === "READY" && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-white" />}
              {b.cleanFirst && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-bad" />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-soft"><b className="font-medium text-ink">{taken}</b> of {w.beds.length} taken{leaving ? <>, <b className="font-medium text-ink">{leaving}</b> leaving within 6 hours</> : ""}</p>
    </Panel>
  );
}
