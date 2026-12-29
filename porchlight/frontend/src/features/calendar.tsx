"use client";

import { Ban, CalendarPlus, Check, ChevronLeft, ChevronRight, MapPin, Pencil, Phone, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Blocks, Card, Empty, Load, PageHead, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Face } from "@/components/shared/face";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Hours, VisitState, VisitView } from "@/gen/views";
import { act } from "@/lib/act";
import { lanes, range } from "@/lib/calendar";
import { plural, shortName } from "@/lib/format";
import { useMe, useNow, useParam } from "@/lib/hooks";
import { VISITS } from "@/lib/names";
import { addDays, dayName, dayOf, fieldTime, minuteFrom, minuteOf, minuteText, momentOf, mondayOf, plainDay, today, weekdayOf } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api } from "@/store/api";

const HOUR = 56; // the height of one hour in pixels
const LOOK: Record<VisitState, string> = {
  BOOKED: "bg-email-soft before:bg-email",
  CONFIRMED: "bg-moss-soft before:bg-moss",
  DONE: "bg-well text-soft before:bg-quiet",
  CANCELLED: "bg-bad-soft text-bad-ink line-through before:bg-bad",
};
const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240, 480].map((m) => ({ value: String(m), label: m < 60 ? `${m} minutes` : `${m / 60} ${m === 60 ? "hour" : "hours"}` }));

export function Calendar() {
  const me = useMe();
  const now = today();
  const [asked, setDay] = useParam<string>("day", now);
  const [visitId, setVisit] = useParam<string>("visit", "");
  const day = /^\d{4}-\d\d-\d\d$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : now;
  const monday = mondayOf(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const q = api.useVisitsQuery({ from: monday, to: days[6] });
  const dispatch = useStoreDispatch();
  const open = q.data?.find((v) => v.id === visitId);
  if (!me) return null;
  const book = (at?: { day: string; minute: number }) => dispatch(show({ window: "visit", at }));
  const live = q.data?.filter((v) => v.state !== "CANCELLED") ?? [];
  const booked = live.filter((v) => v.by === "HELPER").length;
  return (
    <Blocks>
      <PageHead
        title="Calendar"
        note={q.data ? `${plural(live.length, "visit")} this week. ${booked ? `Your AI team booked ${booked === live.length ? "all of them" : booked}.` : ""}` : "Every visit you have promised."}
        action={<Button onClick={() => book()}><CalendarPlus />Book a visit</Button>}
      />
      <Card className="gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="The week before" onClick={() => setDay(addDays(day, -7))}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" aria-label="The week after" onClick={() => setDay(addDays(day, 7))}><ChevronRight /></Button>
          <Button variant="outline" disabled={day === now} onClick={() => setDay(now)}>Today</Button>
          <h2 className="font-semibold max-sm:w-full sm:ml-2">{plainDay(monday, { month: "long", day: "numeric" })} to {plainDay(days[6], { month: "long", day: "numeric" })}</h2>
          <ul className="ml-auto flex gap-4 text-xs text-soft max-sm:hidden">{(["BOOKED", "CONFIRMED", "DONE"] as const).map((s) => <li key={s} className={cn("flex items-center gap-1.5 before:size-2 before:rounded-full", LOOK[s], "bg-transparent")}>{VISITS[s].name}</li>)}</ul>
        </div>
        <Load q={q} rows={1} height="h-[60dvh]">
          {(visits) => (
            <>
              <div className="lg:hidden"><DayList days={days} day={day} pick={setDay} visits={visits} open={setVisit} book={book} /></div>
              <div className="hidden lg:block"><Week days={days} visits={visits} hours={me.shop.hours} open={setVisit} book={book} /></div>
            </>
          )}
        </Load>
      </Card>
      {open && <VisitWindow key={open.id} visit={open} close={() => setVisit("")} />}
    </Blocks>
  );
}

type Book = (at?: { day: string; minute: number }) => void;

/** On small screens: seven days to press, and the visits of one of them. */
function DayList({ days, day, pick, visits, open, book }: { days: string[]; day: string; pick: (d: string) => void; visits: VisitView[]; open: (id: string) => void; book: Book }) {
  const own = visits.filter((v) => v.day === day);
  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label="Day" className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const n = visits.filter((v) => v.day === d && v.state !== "CANCELLED").length;
          return <button key={d} type="button" role="radio" aria-checked={d === day} aria-label={`${plainDay(d, { weekday: "long", month: "long", day: "numeric" })}, ${plural(n, "visit")}`} onClick={() => pick(d)} className={cn("ring-focus grid justify-items-center gap-0.5 rounded-xl py-2 text-xs", d === day ? "bg-pine text-white" : d === today() ? "bg-moss-soft text-moss-ink" : "text-soft")}>{plainDay(d, { weekday: "narrow" })}<span className="figure text-base font-semibold">{Number(d.slice(8))}</span><span className={cn("size-1 rounded-full", n ? "bg-current" : "bg-transparent")} /></button>;
        })}
      </div>
      {own.length ? (
        <ul className="grid gap-2">
          {own.map((v) => <li key={v.id}><button type="button" onClick={() => open(v.id)} className={cn("ring-focus relative flex w-full items-center gap-2.5 overflow-hidden rounded-xl p-2.5 pl-4 text-left before:absolute before:inset-y-0 before:left-0 before:w-1", LOOK[v.state])}><Face face={v.person.face} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.person.name}</span><span className="block truncate text-sm opacity-80">{v.title}</span></span><span className="figure text-right text-sm font-medium">{minuteText(v.minute)}</span></button></li>)}
        </ul>
      ) : <Empty title={`No visits ${day === today() ? "today" : `on ${plainDay(day, { weekday: "long" })}`}`} action={day >= today() && <Button variant="outline" onClick={() => book({ day, minute: 9 * 60 })}><CalendarPlus />Book a visit</Button>} />}
    </div>
  );
}

/** Seven columns with the hours of the shop. A visit can be dragged to another time. */
function Week({ days, visits, hours, open, book }: { days: string[]; visits: VisitView[]; hours: Hours; open: (id: string) => void; book: Book }) {
  const [change] = api.useChangeVisitMutation();
  const [drag, setDrag] = useState<{ visit: VisitView; grip: number } | null>(null);
  const [over, setOver] = useState<{ day: string; minute: number } | null>(null);
  const now = useNow() || Date.now();
  const { start, end } = range(hours, visits);
  const at = (e: { clientY: number; currentTarget: HTMLElement }, grip = 0) => {
    const minute = start * 60 + ((e.clientY - e.currentTarget.getBoundingClientRect().top - grip) / HOUR) * 60;
    return Math.min(Math.max(start * 60, Math.round(minute / 15) * 15), end * 60 - 15);
  };
  const drop = () => {
    if (drag && over && (over.day !== drag.visit.day || over.minute !== drag.visit.minute)) void act(change({ id: drag.visit.id, start: momentOf(over.day, over.minute) }), `Moved to ${plainDay(over.day, { weekday: "long" })} at ${minuteText(over.minute)}. ${shortName(drag.visit.person.name)} gets a message.`);
    setDrag(null);
    setOver(null);
  };
  return (
    <div className="grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]">
      <span />
      {days.map((d) => <h3 key={d} className="flex items-baseline justify-center gap-1.5 border-l pb-2 text-sm"><span className={d === today() ? "font-medium text-moss-ink" : "text-soft"}>{plainDay(d, { weekday: "short" })}</span><span className={cn("figure font-semibold", d === today() && "rounded-md bg-moss px-1.5 text-white dark:text-page")}>{Number(d.slice(8))}</span></h3>)}
      <div aria-hidden className="relative" style={{ height: (end - start) * HOUR }}>{Array.from({ length: end - start }, (_, i) => i > 0 && <span key={i} className="figure absolute right-2 -translate-y-1/2 text-[0.6875rem] text-soft" style={{ top: i * HOUR }}>{minuteText((start + i) * 60)}</span>)}</div>
      {days.map((d) => {
        const own = visits.filter((v) => v.day === d && v.state !== "CANCELLED");
        const place = lanes(own);
        const h = hours[weekdayOf(d)];
        const past = d < today();
        return (
          <div
            key={d}
            className={cn("relative border-l", !past && "cursor-cell")}
            style={{ height: (end - start) * HOUR, backgroundImage: "linear-gradient(var(--line) 1px, transparent 1px)", backgroundSize: `100% ${HOUR}px` }}
            onClick={(e) => e.target === e.currentTarget && !past && book({ day: d, minute: Math.floor(at(e) / 30) * 30 })}
            onDragOver={(e) => (drag && !past ? (e.preventDefault(), setOver({ day: d, minute: at(e, drag.grip) })) : undefined)}
            onDrop={(e) => (e.preventDefault(), drop())}
          >
            {/* What is shaded is closed. */}
            {(h ? [[start * 60, h.from], [h.to, end * 60]] : [[start * 60, end * 60]]).map(([a, b]) => b > a && <span key={a} aria-hidden className="pointer-events-none absolute inset-x-0 bg-[repeating-linear-gradient(135deg,var(--panel)_0_6px,transparent_6px_12px)]" style={{ top: ((a - start * 60) / 60) * HOUR, height: ((b - a) / 60) * HOUR }} />)}
            {!h && !own.length && <span className="pointer-events-none absolute inset-x-0 top-4 text-center text-xs text-soft">Closed</span>}
            {over?.day === d && drag && <span aria-hidden className="pointer-events-none absolute inset-x-1 z-20 rounded-lg border-2 border-dashed border-moss bg-moss-soft/70 p-1.5 text-xs font-medium text-moss-ink" style={{ top: ((over.minute - start * 60) / 60) * HOUR, height: Math.max(26, (drag.visit.minutes / 60) * HOUR - 2) }}>{minuteText(over.minute)}</span>}
            {own.map((v) => {
              const { lane, of } = place.get(v.id) ?? { lane: 0, of: 1 };
              const tall = (v.minutes / 60) * HOUR;
              return (
                <button
                  key={v.id}
                  type="button"
                  draggable={v.state === "BOOKED" || v.state === "CONFIRMED"}
                  onDragStart={(e) => setDrag({ visit: v, grip: e.clientY - e.currentTarget.getBoundingClientRect().top })}
                  onDragEnd={() => (setDrag(null), setOver(null))}
                  onClick={() => open(v.id)}
                  aria-label={`${v.person.name}, ${v.title}, ${minuteText(v.minute)}, ${VISITS[v.state].name}`}
                  className={cn("ring-focus absolute z-10 flex flex-col justify-start overflow-hidden rounded-lg py-1 pr-1.5 pl-2.5 text-left text-xs leading-tight transition-shadow before:absolute before:inset-y-0 before:left-0 before:w-[3px] hover:shadow-md", LOOK[v.state], drag?.visit.id === v.id && "opacity-40")}
                  style={{ top: ((v.minute - start * 60) / 60) * HOUR + 1, height: Math.max(26, tall - 2), left: `calc(${(lane / of) * 100}% + 3px)`, width: `calc(${100 / of}% - 6px)` }}
                >
                  <span className="block truncate font-semibold">{of < 3 ? v.person.name : shortName(v.person.name)}</span>
                  <span className="figure block truncate opacity-80">{minuteText(v.minute)}</span>
                </button>
              );
            })}
            {d === dayOf(now) && minuteOf(now) > start * 60 && minuteOf(now) < end * 60 && <span aria-hidden className="pointer-events-none absolute inset-x-0 z-[5] h-0.5 bg-warn before:absolute before:-top-[3px] before:-left-1 before:size-2 before:rounded-full before:bg-warn" style={{ top: ((minuteOf(now) - start * 60) / 60) * HOUR }} />}
          </div>
        );
      })}
    </div>
  );
}

/** One visit: who, where, when, and what can be done with it. */
function VisitWindow({ visit: v, close }: { visit: VisitView; close: () => void }) {
  const [step, setStep] = useState<"look" | "change" | "cancel">("look");
  const [change, { isLoading, error }] = api.useChangeVisitMutation();
  const { values, text, set } = useForm({ title: v.title, place: v.place, day: v.day, time: fieldTime(v.minute), minutes: String(v.minutes) });
  const name = shortName(v.person.name);
  const open = v.state === "BOOKED" || v.state === "CONFIRMED";
  const over = Date.parse(v.start) < Date.now();
  if (step === "change") return (
    <FormDialog
      open
      onClose={() => setStep("look")}
      title={`Change the visit to ${name}`}
      note={`${name} gets a message when the time changes.`}
      submit="Save"
      busy={isLoading}
      error={otherError(error, ["title", "place", "start"])}
      onSubmit={async () => {
        const start = momentOf(values.day, minuteFrom(values.time));
        if (await act(change({ id: v.id, title: values.title, place: values.place, minutes: Number(values.minutes), ...(start !== v.start && { start }) }), "Saved")) close();
      }}
    >
      <TextField label="What is it about?" error={errorOf(error, "title")} {...text("title")} />
      <TextField label="Where?" error={errorOf(error, "place")} {...text("place")} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <TextField label="Day" type="date" className="col-span-2 sm:col-span-1" error={errorOf(error, "start")} {...text("day")} />
        <TextField label="Time" type="time" step={900} {...text("time")} />
        <PickField label="How long" value={values.minutes} onChange={(m) => set("minutes", m)} options={LENGTHS} />
      </div>
    </FormDialog>
  );
  if (step === "cancel") return <Confirm open onClose={() => setStep("look")} title={`Cancel the visit to ${name}?`} action="Cancel the visit" busy={isLoading} onConfirm={() => void act(change({ id: v.id, state: "CANCELLED" }), `Cancelled. ${name} gets a message.`).then((ok) => ok && close())}>{dayName(v.start)} at {minuteText(v.minute)}. {name} gets a message, and the time is free again.</Confirm>;
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <div className="flex items-center gap-2.5 pr-8">
          <Face face={v.person.face} className="size-12" />
          <div className="min-w-0"><DialogTitle className="text-lg font-semibold">{v.title}</DialogTitle><DialogDescription>With <Link href={`/app/people/${v.person.id}`} className="font-medium text-ink underline underline-offset-4">{v.person.name}</Link></DialogDescription></div>
        </div>
        <div className="grid gap-2 rounded-xl bg-panel p-4 text-[0.9375rem]">
          <p className="text-lg font-semibold">{dayName(v.start)}, {minuteText(v.minute)} <span className="font-normal text-soft">to {minuteText(v.minute + v.minutes)}</span></p>
          {v.place && <p className="flex items-center gap-2 text-soft"><MapPin aria-hidden className="size-4" />{v.place}</p>}
          <p className="flex flex-wrap gap-1.5"><Tag tone={VISITS[v.state].tone} className={v.state === "BOOKED" || v.state === "DONE" ? "bg-sheet" : ""}>{VISITS[v.state].name}</Tag>{v.by === "HELPER" && <Tag icon={Sparkles} className="bg-sheet">Booked by your AI team</Tag>}{v.reminded && <Tag className="bg-sheet">Reminder sent</Tag>}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {v.person.phone && <Button size="lg" className="col-span-2" nativeButton={false} render={<a href={`tel:${v.person.phone.replace(/[^\d+]/g, "")}`} />}><Phone />{v.person.phone}</Button>}
          {open && !over && <><Button size="lg" variant="outline" onClick={() => setStep("change")}><Pencil />Change</Button><Button size="lg" variant="destructive" onClick={() => setStep("cancel")}><Ban />Cancel it</Button></>}
          {open && over && <Button size="lg" variant="soft" className="col-span-2" disabled={isLoading} onClick={() => void act(change({ id: v.id, state: "DONE" }), "Done").then((ok) => ok && close())}><Check />We were there</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
