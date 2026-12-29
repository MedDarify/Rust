"use client";

import { ChevronLeft, ChevronRight, MoveRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Choices, Load, StateTag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { STEPS } from "@/lib/names";
import { addDays, clock, dayOf, dayShort, HOUR, length, MINUTE, minuteOf, shortDate, startOf, today, weekday, WEEKDAYS } from "@/lib/time";
import type { Operation, Schedule as Plan, WorkCenter } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

const QUARTER = 15 * MINUTE;
const ROW = 60;
type View = { from: string; days: number };
type Drag = { id: string; width: number; dx: number; dy: number; x: number; y: number; moved: boolean };

export function Schedule() {
  const can = useCan();
  const [from, setFrom] = useParam<string>("from", "");
  const [span, setSpan] = useParam<"3" | "7" | "14">("days", "7", ["3", "7", "14"]);
  const start = /^\d{4}-\d\d-\d\d$/.test(from) ? from : today();
  const view: View = { from: start, days: Number(span) };
  const q = api.useScheduleQuery(view, POLL);
  const go = (n: number) => setFrom(n ? addDays(start, n) : "");
  return (
    <Section part="Production" note={can("production", "edit") ? "Drag a step to another time, or to another machine of the same kind. Press it to type the time instead." : undefined}
      action={
        <>
          <Choices label="Time" value={span} onChange={setSpan} options={[{ value: "3", label: "3 days" }, { value: "7", label: "Week" }, { value: "14", label: "2 weeks" }]} />
          <span className="flex items-center gap-1"><Button variant="outline" size="icon-lg" aria-label="Earlier" onClick={() => go(-view.days)}><ChevronLeft /></Button><Button variant="outline" size="lg" disabled={!from} onClick={() => go(0)}>Today</Button><Button variant="outline" size="icon-lg" aria-label="Later" onClick={() => go(view.days)}><ChevronRight /></Button></span>
        </>
      }>
      <Load q={q} rows={2}>{(plan) => <Board key={`${start}${span}`} plan={plan} view={view} />}</Load>
    </Section>
  );
}

const LOOKS = { DONE: "bg-well text-soft", RUNNING: "bg-lime text-[#1b1b17]", READY: "bg-info-soft text-info-ink ring-1 ring-info/40 ring-inset", WAITING: "bg-bar text-white dark:bg-[#3b3b34]" } as Record<string, string>;
const isLate = (o: Operation) => o.status !== "DONE" && dayOf(o.plannedEnd) > o.due;

function Board({ plan, view }: { plan: Plan; view: View }) {
  const can = useCan();
  const edit = can("production", "edit");
  const now = useNow();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [open, setOpen] = useState<Operation | null>(null);
  const [move] = api.useMoveStepMutation();
  const from = startOf(view.from);
  const to = startOf(addDays(view.from, view.days));
  const at = (t: number) => ((t - from) / (to - from)) * 100;
  const days = Array.from({ length: view.days }, (_, i) => addDays(view.from, i));
  const place = (c: WorkCenter) => plan.centers.indexOf(c);

  /** Where the dragged step would land. */
  function landing(o: Operation, d: Drag) {
    const ms = Date.parse(o.plannedStart) + (d.dx / d.width) * (to - from);
    const old = plan.centers.findIndex((c) => c.id === o.centerId);
    const target = plan.centers[Math.max(0, Math.min(plan.centers.length - 1, old + Math.round(d.dy / ROW)))];
    const same = target?.kind === plan.centers[old]?.kind;
    return { start: Math.round(ms / QUARTER) * QUARTER, center: same ? target : plan.centers[old], ok: same };
  }
  async function drop(o: Operation) {
    const d = drag;
    setDrag(null);
    if (!d) return;
    if (!d.moved) return setOpen(o);
    const { start, center, ok } = landing(o, d);
    if (!ok || !center || (center.id === o.centerId && start === Date.parse(o.plannedStart))) return;
    await act(move({ id: o.id, centerId: center.id, start: new Date(start).toISOString(), view }), `${o.number} moves to ${center.name}, ${shortDate(start)} at ${clock(start)}`);
  }

  return (
    <div className="lift overflow-hidden rounded-xl bg-sheet sm:rounded-2xl">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Plan of all machines">
        <div className="grid min-w-[64rem] grid-cols-[8.5rem_1fr] sm:grid-cols-[11.5rem_1fr]">
          <div className="sticky left-0 z-20 border-r border-b bg-sheet px-4 py-3 text-xs text-soft">Machine</div>
          <div className="flex border-b">{days.map((d) => <div key={d} className={cn("min-w-0 flex-1 border-r px-2 py-3 text-xs last:border-0", d === today() ? "font-semibold" : "text-soft", [0, 6].includes(weekday(d)) && "bg-muted")}>{WEEKDAYS[weekday(d)]}, {dayShort(d)}</div>)}</div>
          <div className="sticky left-0 z-20 border-r bg-sheet">
            {plan.centers.map((c) => {
              const load = plan.operations.filter((o) => o.centerId === c.id).reduce((n, o) => n + Math.max(0, Math.min(to, Date.parse(o.plannedEnd)) - Math.max(from, Date.parse(o.plannedStart))), 0) / (to - from);
              return (
                <div key={c.id} style={{ height: ROW }} className="flex flex-col justify-center border-b px-4 text-sm last:border-0">
                  {can("floor") ? <Link href={`/app/work-centers/${c.id}`} className="ring-focus truncate rounded-sm font-medium hover:underline">{c.name}</Link> : <span className="truncate font-medium">{c.name}</span>}
                  <span className={cn("text-xs", c.state === "DOWN" ? "text-bad-ink" : "text-soft")}>{c.state === "DOWN" ? "Stopped" : `${Math.round(Math.min(1, load) * 100)}% planned`}</span>
                </div>
              );
            })}
          </div>
          <div className="relative" style={{ height: plan.centers.length * ROW }}>
            <div aria-hidden className="absolute inset-0 flex">{days.map((d) => <div key={d} className={cn("flex-1 border-r last:border-0", [0, 6].includes(weekday(d)) && "bg-muted")} />)}</div>
            {plan.centers.map((c, i) => <div key={c.id} aria-hidden style={{ top: (i + 1) * ROW - 1 }} className="absolute inset-x-0 border-b" />)}
            {drag?.moved && (() => {
              const o = plan.operations.find((x) => x.id === drag.id);
              if (!o) return null;
              const land = landing(o, drag);
              return <div aria-hidden style={{ top: place(land.center) * ROW + 8, left: `${at(land.start)}%`, width: `${at(from + Date.parse(o.plannedEnd) - Date.parse(o.plannedStart))}%`, height: ROW - 16 }} className="absolute rounded-lg border-2 border-dashed border-ring bg-brand-soft/60" />;
            })()}
            {plan.operations.map((o) => {
              const row = plan.centers.findIndex((c) => c.id === o.centerId);
              const [s, e] = [Date.parse(o.plannedStart), Date.parse(o.plannedEnd)];
              if (row < 0 || e <= from || s >= to) return null;
              const [left, right] = [Math.max(0, at(s)), Math.min(100, at(e))];
              const held = drag?.id === o.id ? drag : null;
              const free = edit && (o.status === "WAITING" || o.status === "READY");
              const made = (o.good + o.scrap) / o.qty;
              return (
                <button
                  key={o.id}
                  type="button"
                  title={`${o.number}, ${o.name}: ${shortDate(s)} ${clock(s)} to ${shortDate(e)} ${clock(e)}`}
                  aria-label={`${o.number}, ${o.name} on ${o.centerName}, ${shortDate(s)} at ${clock(s)}, ${STEPS[o.status]?.name ?? o.status}${isLate(o) ? ", late" : ""}`}
                  style={{ top: row * ROW + 8, left: `calc(${left}% + 1px)`, width: `max(6px, calc(${right - left}% - 2px))`, height: ROW - 16, transform: held?.moved ? `translate(${held.dx}px, ${held.dy}px)` : undefined, touchAction: free ? "pan-y" : undefined }}
                  className={cn("ring-focus absolute z-1 overflow-hidden rounded-lg px-2.5 text-left text-xs select-none", LOOKS[o.status], free && "cursor-grab active:cursor-grabbing", held?.moved && "z-10 opacity-85 shadow-xl", isLate(o) && "outline-2 -outline-offset-2 outline-bad")}
                  onPointerDown={(ev) => {
                    if (!free || ev.pointerType === "touch" || ev.button) return;
                    ev.currentTarget.setPointerCapture(ev.pointerId);
                    setDrag({ id: o.id, width: ev.currentTarget.parentElement?.clientWidth || 1, dx: 0, dy: 0, x: ev.clientX, y: ev.clientY, moved: false });
                  }}
                  onPointerMove={(ev) => held && setDrag({ ...held, dx: ev.clientX - held.x, dy: ev.clientY - held.y, moved: held.moved || Math.hypot(ev.clientX - held.x, ev.clientY - held.y) > 4 })}
                  onPointerUp={() => held && void drop(o)}
                  onPointerCancel={() => setDrag(null)}
                  // Pointer presses are handled above; this is for the keyboard, for touch, and for steps that can't move.
                  onClick={(ev) => (ev.detail === 0 || !free || (ev.nativeEvent as PointerEvent).pointerType === "touch") && setOpen(o)}
                >
                  {o.status === "RUNNING" && <span aria-hidden className="absolute inset-y-0 left-0 bg-lime-deep/45" style={{ width: `${made * 100}%` }} />}
                  <span className="relative block truncate font-medium">{o.number}</span>
                  <span className="relative block truncate opacity-75">{o.name}</span>
                </button>
              );
            })}
            {now > from && now < to && <div aria-hidden className="pointer-events-none absolute inset-y-0 z-2 w-0.5 bg-bad" style={{ left: `${at(now)}%` }}><span className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded-b-md bg-bad px-1.5 py-0.5 text-[0.625rem] font-medium text-white">Now</span></div>}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 border-t px-4 py-3 text-xs text-soft">
        {[["RUNNING", "Running"], ["READY", "Can start"], ["WAITING", "Waits for the step before"], ["DONE", "Done"]].map(([k, name]) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden className={cn("size-3 rounded", LOOKS[k])} />{name}</li>)}
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded border-2 border-bad" />Ends after its due day</li>
      </ul>
      {open && <StepDialog o={open} centers={plan.centers} view={view} free={edit && (open.status === "WAITING" || open.status === "READY")} onClose={() => setOpen(null)} />}
    </div>
  );
}

const two = (n: number) => String(n).padStart(2, "0");
function StepDialog({ o, centers, view, free, onClose }: { o: Operation; centers: WorkCenter[]; view: View; free: boolean; onClose: () => void }) {
  const [move, { isLoading, error }] = api.useMoveStepMutation();
  const minute = minuteOf(o.plannedStart);
  const { values, set, text } = useForm({ centerId: o.centerId, day: dayOf(o.plannedStart), time: `${two(Math.floor(minute / 60))}:${two(minute % 60)}` });
  const kind = centers.find((c) => c.id === o.centerId)?.kind;
  const [h, m] = values.time.split(":").map(Number);
  const start = values.day ? startOf(values.day) + (h || 0) * HOUR + (m || 0) * MINUTE : Number.NaN;
  const machines = centers.filter((c) => c.kind === kind);
  return (
    <FormDialog open onClose={onClose} last={!free} title={`${o.number}, ${o.name}`} note={`${plural(o.qty, "piece")} of ${o.itemName}, due ${dayShort(o.due)}`} submit={free ? "Move it" : "Close"} busy={isLoading} error={otherError(error, ["start", "centerId"])}
      onSubmit={async () => {
        if (!free || Number.isNaN(start)) return onClose();
        if (await act(move({ id: o.id, centerId: values.centerId, start: new Date(start).toISOString(), view }), "Moved")) onClose();
      }}>
      <div className="flex flex-wrap items-center gap-3 text-sm"><StateTag of={STEPS} value={o.status} /><span className="text-soft">{shortDate(o.plannedStart)}, {clock(o.plannedStart)}</span><MoveRight className="size-4 text-soft" aria-label="to" /><span className="text-soft">{shortDate(o.plannedEnd)}, {clock(o.plannedEnd)}</span><span className="text-soft">{length(Date.parse(o.plannedEnd) - Date.parse(o.plannedStart))}</span></div>
      {free && (
        <>
          <PickField label="Machine" value={values.centerId} onChange={(v) => set("centerId", v)} error={errorOf(error, "centerId")} hint={machines.length > 1 ? undefined : "No other machine can do this step."} options={machines.map((c) => ({ value: c.id, label: c.name }))} />
          <div className="grid grid-cols-2 gap-4"><TextField label="Day" type="date" error={errorOf(error, "start")} {...text("day")} /><TextField label="Time" type="time" step={900} {...text("time")} /></div>
          <p className="text-xs text-soft">Steps that follow move along when they have to.</p>
        </>
      )}
      <Button type="button" variant="link" className="justify-self-start px-0" nativeButton={false} render={<Link href={`/app/work-orders/${o.workOrderId}`} />}>Open {o.number}</Button>
    </FormDialog>
  );
}
