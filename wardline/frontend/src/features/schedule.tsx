"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, ListPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Filter, Load, PageHead, Panel, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, PickField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { VISITS } from "@/lib/names";
import { addDays, ago, clock, dayTitle, hourText, longDay, minuteOf, today, weekday, WEEKDAYS, weekStart } from "@/lib/time";
import type { Lists, Priority, Visit, Waiting } from "@/lib/types";
import { useStoreState } from "@/store";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { BookingDialog, PatientPick, type Pick } from "./booking";
import { VisitSheet } from "./visit-sheet";

const isDay = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t));

export function SchedulePage() {
  const { data: lists, error, refetch } = api.useListsQuery();
  return <Load q={{ data: lists, error, refetch }}>{(l) => <Schedule lists={l} />}</Load>;
}

function Schedule({ lists }: { lists: Lists }) {
  const can = useCan();
  const edit = can("schedule", "edit");
  const [view, setView] = useParam<"day" | "week" | "waitlist">("view", "day", ["day", "week", "waitlist"]);
  const [asked, setDay] = useParam<string>("day", today());
  const day = isDay(asked) ? asked : today();
  const [doctor, setDoctor] = useParam<string>("doctor", "");
  const [department, setDepartment] = useParam<string>("department", "");
  const saved = useStoreState((s) => s.ui.location);
  const location = lists.locations.some((l) => l.id === saved) ? saved : "";
  const [booking, setBooking] = useState<{ doctorId?: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: line } = api.useWaitlistQuery();

  const doctors = lists.doctors.filter((d) => (!department || d.departmentId === department) && (!location || d.locationId === location));
  const weekDoctor = doctors.find((d) => d.id === doctor) ?? doctors[0];
  const from = view === "week" ? weekStart(day) : day;
  const query = view === "week" ? { from, to: addDays(from, 6), doctorId: weekDoctor?.id } : { from: day, to: day, locationId: location, departmentId: department };
  const visits = api.useVisitsQuery(query, { ...POLL, skip: view === "waitlist" || (view === "week" && !weekDoctor) });
  const list = visits.data ?? [];
  const step = view === "week" ? 7 : 1;
  const open = list.find((v) => v.id === openId);
  return (
    <>
      <PageHead title="Schedule" note={view === "week" ? `${dayTitle(from)} to ${dayTitle(addDays(from, 6))}` : view === "day" ? longDay(day) : "People who take the first free time"}>
        {edit && <><Button variant="outline" size="lg" onClick={() => setWaiting(true)}><ListPlus />Add to the waitlist</Button><Button size="lg" onClick={() => setBooking({ doctorId: view === "week" ? weekDoctor?.id : undefined })}><CalendarPlus />Book a visit</Button></>}
      </PageHead>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <Choices label="View" value={view} onChange={setView} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "waitlist", label: "Waitlist", count: line?.length }]} />
        {view !== "waitlist" && (
          <>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-lg" aria-label="Earlier" onClick={() => setDay(addDays(day, -step))}><ChevronLeft /></Button>
              <Button variant="outline" size="lg" onClick={() => setDay(today())}>Today</Button>
              <Button variant="outline" size="icon-lg" aria-label="Later" onClick={() => setDay(addDays(day, step))}><ChevronRight /></Button>
            </div>
            <Filter label="Department" value={department} onChange={setDepartment} all="All departments" options={lists.departments.map((d) => ({ value: d.id, label: d.name }))} />
            {view === "week" && weekDoctor && <Filter label="Doctor" value={weekDoctor.id} onChange={setDoctor} options={doctors.map((d) => ({ value: d.id, label: d.name }))} />}
          </>
        )}
      </div>
      {view === "waitlist" ? <Waitlist edit={edit} /> : view === "week" ? (
        weekDoctor ? <Load q={visits}>{() => <Grid key="week" visits={list} onOpen={setOpenId} columns={Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ key: d, title: `${WEEKDAYS[weekday(d)]} ${Number(d.slice(8))}`, sub: d === today() ? "Today" : weekDoctor.workDays.includes(weekday(d)) ? "Clinic day" : "No clinic", today: d === today(), of: (v: Visit) => v.day === d, open: weekDoctor.workDays.includes(weekday(d)) ? [weekDoctor.startMinute, weekDoctor.endMinute] : null }))} />}</Load> : <Empty title="No doctors here" className="bg-sheet">Pick another department or location.</Empty>
      ) : (
        <Load q={visits}>
          {() => {
            // Doctors with a clinic today, and anyone else who has a visit anyway.
            const working = doctors.filter((d) => d.workDays.includes(weekday(day)) || list.some((v) => v.doctorId === d.id));
            return working.length ? <Grid key="day" visits={list} onOpen={setOpenId} columns={working.map((d) => ({ key: d.id, title: d.name, sub: lists.departments.find((x) => x.id === d.departmentId)?.name ?? "", today: day === today(), of: (v: Visit) => v.doctorId === d.id, open: d.workDays.includes(weekday(day)) ? [d.startMinute, d.endMinute] : null }))} /> : <Empty title="No clinic on this day" className="bg-sheet">Nobody from this selection works on {longDay(day)}.</Empty>;
          }}
        </Load>
      )}
      {booking && <BookingDialog start={booking} onClose={() => setBooking(null)} />}
      {waiting && <WaitingDialog lists={lists} onClose={() => setWaiting(false)} />}
      {open && <VisitSheet visit={open} onClose={() => setOpenId(null)} />}
    </>
  );
}

const LOOK: Record<string, string> = {
  DONE: "bg-bar text-white dark:ring-1 dark:ring-line",
  CHECKED_IN: "bg-warn-soft text-warn-ink ring-1 ring-warn/50 ring-inset",
  IN_VISIT: "glow text-white",
  DIAGNOSTICS: "glow text-white",
  CHECKOUT: "glow text-white",
  CONFIRMED: "bg-brand-soft text-good ring-1 ring-brand-line ring-inset",
  BOOKED: "bg-sheet text-ink ring-1 ring-quiet ring-inset",
  NO_SHOW: "bg-bad-soft text-bad-ink",
  CANCELLED: "bg-well text-soft line-through",
};
type Column = { key: string; title: string; sub: string; today: boolean; of: (v: Visit) => boolean; open: number[] | null };
const SCALE = 1.5; // pixels for a minute

/** Hours go down, doctors or days go across. */
function Grid({ visits, columns, onOpen }: { visits: Visit[]; columns: Column[]; onOpen: (id: string) => void }) {
  const now = useNow();
  const starts = [...columns.flatMap((c) => (c.open ? [c.open[0]] : [])), ...visits.map((v) => v.startMinute)];
  const ends = [...columns.flatMap((c) => (c.open ? [c.open[1]] : [])), ...visits.map((v) => v.startMinute + v.minutes)];
  const first = Math.floor(Math.min(8 * 60, ...starts) / 60);
  const last = Math.ceil(Math.max(18 * 60, ...ends) / 60);
  const top = (minute: number) => (minute - first * 60) * SCALE;
  const line = now ? minuteOf(now) : -1;
  return (
    <div className="lift overflow-hidden rounded-xl bg-sheet sm:rounded-2xl">
      <div className="max-h-[calc(100dvh-15rem)] min-h-96 overflow-auto overscroll-x-contain" tabIndex={0} role="region" aria-label="Visits by time">
        <div className="grid w-max min-w-full" style={{ gridTemplateColumns: `3.75rem repeat(${columns.length}, minmax(9.5rem, 1fr))` }}>
          <div className="sticky top-0 left-0 z-30 border-b bg-sheet" />
          {columns.map((c) => <div key={c.key} className="sticky top-0 z-20 min-w-0 border-b border-l bg-sheet px-3 py-2.5"><p className="truncate text-sm font-semibold">{c.title}</p><p className={cn("truncate text-xs", c.sub === "Today" ? "font-medium text-good" : "text-soft")}>{c.sub}</p></div>)}
          <div className="sticky left-0 z-10 bg-sheet" style={{ height: (last - first) * 60 * SCALE }}>
            {Array.from({ length: last - first }, (_, i) => <span key={i} className="figure absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-soft first:translate-y-1" style={{ top: i * 60 * SCALE }}>{hourText(first + i)}</span>)}
          </div>
          {columns.map((c) => (
            <ul key={c.key} aria-label={c.title} className="relative border-l bg-muted" style={{ height: (last - first) * 60 * SCALE }}>
              {c.open && <li aria-hidden className="absolute inset-x-0 bg-sheet" style={{ top: top(c.open[0]), height: (c.open[1] - c.open[0]) * SCALE }} />}
              {Array.from({ length: last - first }, (_, i) => <li key={i} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ top: i * 60 * SCALE }} />)}
              {visits.filter(c.of).map((v) => (
                <li key={v.id} className="absolute inset-x-1" style={{ top: top(v.startMinute) + 1, height: v.minutes * SCALE - 2, zIndex: v.status === "CANCELLED" ? 1 : 2 }}>
                  <button type="button" onClick={() => onOpen(v.id)} aria-label={`${clock(v.startsAt)}, ${v.patient}, ${v.kind}, ${VISITS[v.status].name}`} className={cn("ring-focus block size-full overflow-hidden rounded-lg px-2 py-0.5 text-left text-xs leading-[1.15rem]", LOOK[v.status])}>
                    <span className="block truncate font-semibold">{v.patient}</span>
                    {v.minutes >= 30 && <span className="block truncate opacity-90">{clock(v.startsAt)}, {v.kind}</span>}
                  </button>
                </li>
              ))}
              {c.today && line >= first * 60 && line <= last * 60 && <li aria-hidden className="pointer-events-none absolute inset-x-0 z-[3] h-0.5 bg-bad" style={{ top: top(line) }} />}
            </ul>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 border-t px-4 py-3 text-xs text-soft">{["BOOKED", "CONFIRMED", "CHECKED_IN", "IN_VISIT", "DONE", "NO_SHOW"].map((s) => <li key={s} className="flex items-center gap-1.5"><span aria-hidden className={cn("size-3 rounded-[4px]", LOOK[s])} />{VISITS[s as Visit["status"]].name}</li>)}</ul>
    </div>
  );
}

function Waitlist({ edit }: { edit: boolean }) {
  const q = api.useWaitlistQuery(undefined, POLL);
  const [booking, setBooking] = useState<Waiting | null>(null);
  const [leaving, setLeaving] = useState<Waiting | null>(null);
  const [remove, { isLoading }] = api.useRemoveWaitingMutation();
  return (
    <Load q={q}>
      {(list) => list.length ? (
        <Panel title={plural(list.length, "person waits", "people wait")} note="Urgent requests first, then the longest wait. The scheduling agent looks for free times too.">
          <ul>
            {list.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b py-3.5 first:pt-0 last:border-0 last:pb-0">
                <div className="min-w-0 text-sm"><p className="flex flex-wrap items-center gap-2 font-medium">{w.patient}{w.priority === "URGENT" && <Tag tone="bad">Urgent</Tag>}</p><p className="mt-0.5 text-soft">{w.kind}, {w.department}{w.doctor ? `, only ${w.doctor}` : ""}. Asked {ago(w.createdAt)}.</p></div>
                {edit && <div className="flex gap-1.5"><Button variant="ghost" size="icon-lg" aria-label={`Take ${w.patient} off the waitlist`} onClick={() => setLeaving(w)}><Trash2 /></Button><Button variant="outline" size="lg" onClick={() => setBooking(w)}>Find a time</Button></div>}
              </li>
            ))}
          </ul>
          {booking && <BookingDialog start={{ patient: { id: booking.patientId, name: booking.patient }, doctorId: booking.doctorId ?? undefined, kind: booking.kind, waiting: booking }} onClose={() => setBooking(null)} />}
          <Confirm open={!!leaving} onClose={() => setLeaving(null)} title={`Take ${leaving?.patient} off the waitlist?`} action="Take off" busy={isLoading} onConfirm={async () => { if (leaving && (await act(remove(leaving.id), "Taken off the waitlist"))) setLeaving(null); }}>They keep the visits that are already booked.</Confirm>
        </Panel>
      ) : <Empty title="Nobody is waiting" className="bg-sheet">Add someone who wants an earlier time than you can offer.</Empty>}
    </Load>
  );
}

function WaitingDialog({ lists, onClose }: { lists: Lists; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddWaitingMutation();
  const [patient, setPatient] = useState<Pick | null>(null);
  const [departmentId, setDepartment] = useState("");
  const [doctorId, setDoctor] = useState("");
  const [kind, setKind] = useState("");
  const [priority, setPriority] = useState<Priority>("ROUTINE");
  const err = (f: string) => errorOf(error, f);
  return (
    <FormDialog open onClose={onClose} title="Add to the waitlist" submit="Add" busy={isLoading} error={otherError(error, ["patientId", "departmentId", "doctorId", "kind"])} onSubmit={async () => {
      if ("data" in (await add({ patientId: patient?.id ?? "", departmentId, doctorId: doctorId || null, kind, priority }))) {
        toast.success(`${patient?.name} is on the waitlist`);
        onClose();
      }
    }}>
      <PatientPick value={patient} onChange={setPatient} error={err("patientId")} />
      <PickField label="Department" value={departmentId} onChange={(v) => { setDepartment(v); setDoctor(""); }} options={lists.departments.map((d) => ({ value: d.id, label: d.name }))} error={err("departmentId")} />
      <PickField label="Doctor" hint="Optional. Leave it empty when any doctor is fine." value={doctorId} onChange={setDoctor} options={lists.doctors.filter((d) => d.departmentId === departmentId).map((d) => ({ value: d.id, label: d.name }))} error={err("doctorId")} />
      <PickField label="Kind of visit" value={kind} onChange={setKind} options={lists.visitKinds.map((k) => ({ value: k.name, label: `${k.name}, ${k.minutes} min` }))} error={err("kind")} />
      <Choices label="Priority" value={priority} onChange={setPriority} options={[{ value: "ROUTINE", label: "Routine" }, { value: "URGENT", label: "Urgent" }]} />
    </FormDialog>
  );
}
