"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Choices, Empty, Filter, Load, PersonMark, StateTag } from "@/components/shared/bits";
import { BookDialog } from "@/components/shared/booking";
import { useClinics } from "@/components/shared/clinic";
import { VisitSheet } from "@/components/shared/visit-sheet";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { count, plural, share } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { kindName, KINDS, VISITS } from "@/lib/names";
import { addDays, addMonths, clock, dayLong, dayOf, dayShort, minuteOf, minuteText, monday, monthName, today, WEEKDAYS, weekday } from "@/lib/time";
import type { Appointment, Calendar, Clinic, StaffDay } from "@/lib/types";
import { api } from "@/store/api";

type View = "day" | "week" | "month";
const GONE = ["CANCELLED", "NO_SHOW", "LEFT"];

export function Appointments() {
  const [view, setView] = useParam<View>("view", "day", ["day", "week", "month"]);
  const [day, setDay] = useParam("day", today());
  const [picked, setClinic] = useParam("clinic", "");
  const { clinics, options } = useClinics();
  const clinic = clinics.find((c) => c.id === picked) ?? clinics[0];
  const [booking, setBooking] = useState(false);
  const can = useCan();
  const router = useRouter();
  const path = usePathname();
  const step = (n: number) => setDay(view === "month" ? `${addMonths(day, n)}-01` : addDays(day, view === "week" ? n * 7 : n));
  const first = monday(day);
  const openDay = (d: string) => router.push(`${path}?day=${d}${picked && `&clinic=${picked}`}`);
  const title = view === "month" ? monthName(day) : view === "week" ? `${dayShort(first)} to ${dayShort(addDays(first, 6))}` : dayLong(day);
  return (
    <Section part="Appointments" title={title} action={can("schedule", "edit") && <Button size="lg" onClick={() => setBooking(true)}><Plus />Book a visit</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border bg-sheet">
          <Button variant="ghost" size="icon" aria-label="Earlier" onClick={() => step(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" disabled={day === today()} onClick={() => setDay(today())}>Today</Button>
          <Button variant="ghost" size="icon" aria-label="Later" onClick={() => step(1)}><ChevronRight /></Button>
        </div>
        <Choices label="View" value={view} onChange={setView} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
        {clinic && <Filter label="Clinic" value={clinic.id} onChange={setClinic} options={options} />}
      </div>
      {clinic && (view === "day" ? <DayView day={day} clinic={clinic} /> : view === "week" ? <WeekView first={first} clinic={clinic} onDay={openDay} /> : <MonthView month={day.slice(0, 7)} clinic={clinic} onDay={openDay} />)}
      {booking && <BookDialog start={{ clinicId: clinic?.id, day }} onClose={() => setBooking(false)} />}
    </Section>
  );
}

const PX = 1.5;
function DayView({ day, clinic }: { day: string; clinic: Clinic }) {
  const q = api.useCalendarQuery({ from: day, to: day, clinic: clinic.id, staff: "" });
  const [open, setOpen] = useState("");
  const [all, setAll] = useParam("cancelled", "", ["", "show"]);
  return (
    <Load q={q}>
      {(d) => {
        const closed = d.closed[0];
        if (closed) return <Empty title={`${clinic.name} is closed on this day`}>{closed.reason}</Empty>;
        const shown = d.appointments.filter((a) => all || !GONE.includes(a.status));
        const by = (s: string) => d.appointments.filter((a) => a.status === s).length;
        const gone = d.appointments.length - d.appointments.filter((a) => !GONE.includes(a.status)).length;
        return (
          <>
            <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
              <span>{plural(d.appointments.length - gone, "visit")}</span>
              {by("ARRIVED") > 0 && <span>{by("ARRIVED")} waiting</span>}
              {by("IN_ROOM") > 0 && <span>{by("IN_ROOM")} in a room</span>}
              {by("DONE") > 0 && <span>{by("DONE")} finished</span>}
              {gone > 0 && <button type="button" className="ring-focus rounded-sm underline underline-offset-4 hover:text-ink" aria-pressed={!!all} onClick={() => setAll(all ? "" : "show")}>{all ? "Hide" : "Show"} {gone} that did not happen</button>}
            </p>
            {d.appointments.length ? <><Grid d={{ ...d, appointments: shown }} day={day} clinic={clinic} onOpen={setOpen} /><DayList rows={shown} onOpen={setOpen} /></> : <Empty title="No visits on this day">Book the first one, or pick another day.</Empty>}
            <VisitSheet visit={d.appointments.find((a) => a.id === open) ?? null} onClose={() => setOpen("")} />
          </>
        );
      }}
    </Load>
  );
}

/** One column for each provider, and time from top to bottom. */
function Grid({ d, day, clinic, onOpen }: { d: Calendar; day: string; clinic: Clinic; onOpen: (id: string) => void }) {
  const now = useNow();
  const people = d.staff.filter((s) => s.booked > 0 || !s.off).filter((s) => d.appointments.some((a) => a.staffId === s.id) || s.to > 0);
  const starts = Math.min(clinic.opens, ...d.appointments.map((a) => minuteOf(a.startsAt)));
  const ends = Math.max(clinic.closes, ...d.appointments.map((a) => minuteOf(a.startsAt) + a.minutes));
  const from = Math.floor(starts / 60) * 60;
  const to = Math.ceil(ends / 60) * 60;
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const line = now && dayOf(now) === day ? minuteOf(now) : -1;
  return (
    <div className="overflow-x-auto rounded-xl border bg-sheet max-md:hidden" tabIndex={0} role="region" aria-label="Calendar of the day">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `4rem repeat(${people.length}, minmax(10.5rem, 1fr))` }}>
        <div className="sticky left-0 z-20 border-r border-b bg-sheet" />
        {people.map((s) => <StaffHead key={s.id} s={s} />)}
        <div className="sticky left-0 z-20 border-r bg-sheet" style={{ height: (to - from) * PX }}>
          {hours.slice(0, -1).map((h) => <span key={h} className="figure absolute right-2 text-xs text-soft" style={{ top: (h - from) * PX + 4 }}>{minuteText(h).replace(":00", "")}</span>)}
        </div>
        {people.map((s) => (
          <div key={s.id} className="relative border-r last:border-0" style={{ height: (to - from) * PX, backgroundImage: "linear-gradient(var(--line) 1px, transparent 1px)", backgroundSize: `100% ${60 * PX}px` }}>
            {s.to > 0 && <><Off top={0} height={(s.from - from) * PX} /><Off top={(s.to - from) * PX} height={(to - s.to) * PX} /></>}
            {line > from && line < to && <span aria-hidden className="absolute inset-x-0 z-10 h-0.5 bg-bad" style={{ top: (line - from) * PX }} />}
            {d.appointments.filter((a) => a.staffId === s.id).map((a) => <Block key={a.id} a={a} top={(minuteOf(a.startsAt) - from) * PX} onOpen={onOpen} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
const Off = ({ top, height }: { top: number; height: number }) => (height > 0 ? <span aria-hidden className="hatch absolute inset-x-0 text-soft" style={{ top, height }} /> : null);

function StaffHead({ s }: { s: StaffDay }) {
  return <div className="flex min-w-0 items-center gap-2 border-r border-b bg-sheet p-2.5 last:border-r-0"><PersonMark name={s.name.replace("Dr. ", "")} className="size-8" /><span className="min-w-0 text-sm"><span className="block truncate font-medium">{s.name}</span><span className="block truncate text-xs text-soft">{s.off ? "Off today" : s.late > 0 ? `${s.late} min late` : s.title}</span></span></div>;
}

function Block({ a, top, onOpen }: { a: Appointment; top: number; onOpen: (id: string) => void }) {
  const over = GONE.includes(a.status);
  const color = KINDS[a.kind]?.color ?? "var(--soft)";
  return (
    <button
      type="button"
      onClick={() => onOpen(a.id)}
      aria-label={`${clock(a.startsAt)}, ${a.patientName}, ${kindName(a.kind)}, ${VISITS[a.status]?.name}`}
      style={{ top: top + 1, height: a.minutes * PX - 2, borderLeftColor: color, background: `color-mix(in oklab, ${color} ${a.status === "DONE" ? 7 : 14}%, var(--sheet))` }}
      className={cn("ring-focus absolute inset-x-1 overflow-hidden rounded-md border-l-[3px] px-2 py-0.5 text-left text-xs leading-4 hover:brightness-95 focus-visible:z-20", over && "opacity-60 line-through", a.status === "DONE" && "text-soft")}
    >
      <span className="flex items-center gap-1.5"><span className="truncate font-medium">{a.patientName}</span>{["ARRIVED", "IN_ROOM"].includes(a.status) && <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", a.status === "ARRIVED" ? "bg-warn" : "bg-info")} />}</span>
      {a.minutes >= 30 && <span className="block truncate text-soft">{clock(a.startsAt)}, {kindName(a.kind).toLowerCase()}</span>}
    </button>
  );
}

function DayList({ rows, onOpen }: { rows: Appointment[]; onOpen: (id: string) => void }) {
  return (
    <ul className="overflow-hidden rounded-xl border bg-sheet md:hidden">
      {rows.map((a) => <li key={a.id} className="border-b last:border-0"><button type="button" onClick={() => onOpen(a.id)} className="ring-focus flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm"><span className="figure w-16 shrink-0 text-soft">{clock(a.startsAt)}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.patientName}</span><span className="block truncate text-xs text-soft">{kindName(a.kind)}, {a.staffName}</span></span><StateTag of={VISITS} value={a.status} /></button></li>)}
    </ul>
  );
}

/** Who has how much to do on which day. */
function WeekView({ first, clinic, onDay }: { first: string; clinic: Clinic; onDay: (day: string) => void }) {
  const q = api.useCalendarQuery({ from: first, to: addDays(first, 6), clinic: clinic.id, staff: "" });
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  return (
    <Load q={q}>
      {(d) => {
        const live = d.appointments.filter((a) => !GONE.includes(a.status)).map((a) => ({ ...a, day: dayOf(a.startsAt) }));
        const people = [...new Map(live.map((a) => [a.staffId, a.staffName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const cell = (staff: string, day: string) => live.filter((a) => a.staffId === staff && a.day === day);
        const most = Math.max(1, ...people.flatMap(([id]) => days.map((x) => cell(id, x).reduce((n, a) => n + a.minutes, 0))));
        if (!live.length) return <Empty title="No visits in this week">Pick another week, or book the first one.</Empty>;
        return (
          <div className="overflow-x-auto rounded-xl border bg-sheet" tabIndex={0} role="region" aria-label="Visits of the week">
            <table className="w-full min-w-[52rem] text-sm">
              <thead><tr className="border-b">
                <th scope="col" className="w-52 p-3 text-left text-xs font-medium text-soft">Booked visits</th>
                {days.map((x) => { const shut = d.closed.find((c) => c.day === x); return <th key={x} scope="col" className="p-1.5 text-left font-normal"><button type="button" onClick={() => onDay(x)} className={cn("ring-focus block w-full rounded-md text-left px-1.5 py-1 hover:bg-muted", x === today() && "bg-mint")}><span className="block font-medium">{WEEKDAYS[weekday(x)]}, {dayShort(x)}</span><span className="text-xs text-soft">{shut ? shut.reason : plural(live.filter((a) => a.day === x).length, "visit")}</span></button></th>; })}
              </tr></thead>
              <tbody>
                {people.map(([id, name]) => (
                  <tr key={id} className="border-b last:border-0">
                    <th scope="row" className="p-3 text-left font-medium">{name}</th>
                    {days.map((x) => {
                      const mine = cell(id, x);
                      const total = mine.reduce((n, a) => n + a.minutes, 0);
                      return <td key={x} className="px-3 py-2 align-top">{mine.length ? <><span className="figure">{mine.length}</span><span className="text-xs text-soft">, {Math.floor(total / 60)} h {total % 60 ? `${total % 60} min` : ""}</span><span aria-hidden className="mt-1 flex h-1.5 gap-px overflow-hidden rounded-sm" style={{ width: `${(total / most) * 100}%` }}>{Object.entries(KINDS).map(([k, { color }]) => { const m = mine.filter((a) => a.kind === k).reduce((n, a) => n + a.minutes, 0); return m ? <span key={k} style={{ flex: m, background: color }} /> : null; })}</span></> : <span className="text-quiet">Free</span>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t p-3 text-xs text-soft">{Object.entries(KINDS).map(([k, { name, color }]) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: color }} />{name}</li>)}</ul>
          </div>
        );
      }}
    </Load>
  );
}

function MonthView({ month, clinic, onDay }: { month: string; clinic: Clinic; onDay: (day: string) => void }) {
  const q = api.useMonthQuery({ from: `${month}-01`, clinic: clinic.id });
  const lead = (weekday(`${month}-01`) + 6) % 7;
  return (
    <Load q={q}>
      {(d) => (
        <>
          <p className="mb-3 text-sm text-soft">{plural(d.days.reduce((n, x) => n + x.booked, 0), "visit")} in {monthName(month)}. The bar shows how much of the day is booked.</p>
          <div className="overflow-hidden rounded-xl border bg-line">
            <ol className="grid grid-cols-7 gap-px">
              {[1, 2, 3, 4, 5, 6, 0].map((w) => <li key={w} aria-hidden className="bg-sheet px-2 py-2 text-xs text-soft sm:px-3">{WEEKDAYS[w]}</li>)}
              {Array.from({ length: lead }, (_, i) => <li key={`a${i}`} aria-hidden className="bg-page" />)}
              {d.days.map((x) => {
                const full = x.capacity ? x.booked / x.capacity : 0;
                return (
                  <li key={x.day} className="bg-sheet">
                    <button type="button" onClick={() => onDay(x.day)} aria-label={`${dayLong(x.day)}, ${x.closed ? "closed" : plural(x.booked, "visit")}`} className={cn("flex h-20 w-full flex-col items-start p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:h-28 sm:p-3", x.closed && "hatch text-soft")}>
                      <span className={cn("figure grid h-6 min-w-6 place-items-center rounded-md text-sm", x.day === today() && "bg-ink px-1.5 font-medium text-page")}>{Number(x.day.slice(8))}</span>
                      {x.closed ? <span className="mt-auto text-xs">Closed</span> : x.capacity > 0 && <span className="mt-auto w-full"><span className="numeral text-lg sm:text-xl">{count(x.booked)}</span><span className="ml-1 text-xs text-soft max-sm:hidden">{share(full)} full</span><span aria-hidden className="mt-1 block h-1 rounded-sm bg-well"><span className="block h-full rounded-sm bg-[var(--c1)]" style={{ width: `${Math.min(100, full * 100)}%` }} /></span></span>}
                    </button>
                  </li>
                );
              })}
              {Array.from({ length: (7 - ((lead + d.days.length) % 7)) % 7 }, (_, i) => <li key={`z${i}`} aria-hidden className="bg-page" />)}
            </ol>
          </div>
        </>
      )}
    </Load>
  );
}
