"use client";

import { ChevronLeft, ChevronRight, Pencil, Plus, TriangleAlert, UserPlus } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Columns, NameBars } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Figure, Figures, Load, Panel, Person, PersonMark, Row, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { ClinicFilter, useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, minutes, plural, share } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { JOBS, KINDS, kindName, LEAVE, picks } from "@/lib/names";
import { addDays, dayFull, dayLong, dayShort, dayTitle, minuteInput, minuteOfInput, minuteText, monday, today, WEEKDAYS, weekday } from "@/lib/time";
import type { Shift, StaffFile, StaffMember, TimeOff, Week } from "@/lib/types";
import { api } from "@/store/api";

const short = (name: string) => name.replace("Dr. ", "");
const soon = (s: StaffMember) => !!s.licenceUntil && s.licenceUntil <= addDays(today(), 60);

export function StaffPage() {
  const { typed, setTyped, calm } = useSearchText();
  const [role, setRole] = useParam("role", "");
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useStaffQuery({ q: calm, role, clinic });
  const [adding, setAdding] = useState(false);
  const { nameOf } = useClinics();
  const can = useCan();
  return (
    <Section part="Staff" title={q.data ? (q.data.licencesSoon ? `${plural(q.data.licencesSoon, "licence runs", "licences run")} out within 60 days` : `${plural(q.data.rows.length, "person", "people")} work here`) : "Staff"} note={q.data && (q.data.offToday ? `${plural(q.data.offToday, "person is", "people are")} off today.` : "Nobody is off today.")} action={can("workforce", "edit") && <Button size="lg" onClick={() => setAdding(true)}><UserPlus />Add a person</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2"><Choices label="Job" value={role} onChange={setRole} options={[{ value: "", label: "All" }, ...picks(JOBS)]} /><SearchField label="Name" value={typed} onChange={setTyped} className="min-w-44 flex-1 sm:max-w-xs" /><ClinicFilter value={clinic} onChange={setClinic} /></div>
      <Load q={q}>
        {(d) => d.rows.length ? (
          <ListTable label="Staff" rows={d.rows} href={(s) => `/app/workforce/${s.id}`} small={(s) => <>{nameOf(s.clinicId)}, {JOBS[s.role]}</>} columns={[
            { name: "Name", cell: (s) => <Person name={s.name} sub={s.title} className={s.active ? undefined : "opacity-55"} /> },
            { name: "Clinic", from: "md", cell: (s) => nameOf(s.clinicId) },
            { name: "Visits in 30 days", from: "lg", right: true, cell: (s) => <span className="figure">{s.visits ? count(s.visits) : "–"}</span> },
            { name: "On time", from: "lg", right: true, cell: (s) => <span className="figure">{s.visits ? share(s.onTime) : "–"}</span> },
            { name: "Hours in 30 days", from: "xl", right: true, cell: (s) => <span className="figure">{Math.round(s.hours)}</span> },
            { name: "Licence", right: true, cell: (s) => !s.active ? <Tag>Left</Tag> : !s.licenceUntil ? <span className="text-soft">Not needed</span> : soon(s) ? <Tag tone={s.licenceUntil < today() ? "bad" : "warn"}>until {dayShort(s.licenceUntil)}</Tag> : <span className="whitespace-nowrap text-soft">until {dayFull(s.licenceUntil)}</span> },
          ]} />
        ) : <Empty title="Nobody fits">Take a filter off to see more.</Empty>}
      </Load>
      {adding && <MemberForm onClose={() => setAdding(false)} />}
    </Section>
  );
}

const FIELDS = ["name", "title", "role", "clinic", "email", "phone", "licenceNo", "licenceUntil", "active"];
function MemberForm({ m, onClose }: { m?: StaffMember; onClose: () => void }) {
  const { options } = useClinics();
  const [save, { isLoading, error }] = api.useSaveMemberMutation();
  const { values, set, text } = useForm({ name: m?.name ?? "", title: m?.title ?? "", role: m?.role ?? "NURSE", clinicId: m?.clinicId ?? options[0]?.value ?? "", email: m?.email ?? "", phone: m?.phone ?? "", licenceNo: m?.licenceNo ?? "", licenceUntil: m?.licenceUntil ?? "", active: m?.active ?? true });
  return (
    <FormDialog open wide onClose={onClose} title={m ? `Change ${m.name}` : "Add a person"} note={m ? undefined : "This adds them to the plan. To let them sign in, invite them in the settings."} submit={m ? "Save" : "Add"} busy={isLoading} error={otherError(error, FIELDS)} onSubmit={async () => { if ("data" in (await save({ id: m?.id ?? "", ...values }))) onClose(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" autoFocus error={errorOf(error, "name")} {...text("name")} />
        <TextField label="Title" placeholder="Registered nurse" error={errorOf(error, "title")} {...text("title")} />
        <PickField label="Job" value={values.role} onChange={(v) => set("role", v)} options={picks(JOBS)} error={errorOf(error, "role")} />
        <PickField label="Clinic" value={values.clinicId} onChange={(v) => set("clinicId", v)} options={options} error={errorOf(error, "clinic")} />
        <TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} />
        <TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} />
        <TextField label="Licence number" hint="Leave empty when none is needed" error={errorOf(error, "licenceNo")} {...text("licenceNo")} />
        <TextField label="Licence until" type="date" error={errorOf(error, "licenceUntil")} {...text("licenceUntil")} />
      </div>
      {m && <SwitchField label="Works here" hint={errorOf(error, "active") ? <span className="text-destructive">{errorOf(error, "active")}</span> : "Turn it off when somebody leaves. Their past visits stay."} checked={values.active} onChange={(v) => set("active", v)} />}
    </FormDialog>
  );
}

export function StaffFilePage({ id }: { id: string }) {
  const q = api.useMemberQuery(id);
  return <><BackLink href="/app/workforce">Staff</BackLink><Load q={q}>{(f) => <StaffView f={f} />}</Load></>;
}
function StaffView({ f }: { f: StaffFile }) {
  const m = f.member;
  const { nameOf } = useClinics();
  const can = useCan();
  const [open, setOpen] = useState<"edit" | "off" | null>(null);
  const seen = f.visits.reduce((n, v) => n + v.value, 0);
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-4">
        <PersonMark name={short(m.name)} className="size-16 text-lg" />
        <div className="min-w-0 flex-1 basis-60"><h1 className="say text-3xl sm:text-4xl">{m.name}</h1><p className="mt-1 text-sm text-soft">{m.title}, {nameOf(m.clinicId)}. Here since {dayFull(m.startsOn)}.</p></div>
        <div className="flex flex-wrap gap-2"><Button size="lg" variant="outline" onClick={() => setOpen("off")}>Ask for time off</Button>{can("workforce", "edit") && <Button size="lg" variant="outline" onClick={() => setOpen("edit")}><Pencil />Details</Button>}</div>
      </header>
      {soon(m) && <p className="mb-4 flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-sm text-warn-ink"><TriangleAlert className="size-4 shrink-0" aria-hidden />{m.licenceUntil < today() ? `The licence ran out on ${dayFull(m.licenceUntil)}.` : `The licence runs out on ${dayFull(m.licenceUntil)}.`} Visits after that day can’t be billed.</p>}
      {seen > 0 && <Figures><Figure label="Visits in 30 days" value={count(m.visits)} /><Figure label="Started on time" value={share(m.onTime)}>Within 15 minutes</Figure><Figure label="Patients wait" value={minutes(f.wait)}>On average</Figure><Figure label="Did not come" value={share(f.noShow, 1)}>Of the booked visits</Figure></Figures>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {seen > 0 && <Panel title="Visits each week" note="The last twelve weeks"><Columns name="Visits" rows={f.visits.map((v) => ({ label: dayShort(v.key), value: v.value }))} /></Panel>}
        {f.kinds.length > 0 && <Panel title="Kinds of visits"><NameBars rows={f.kinds.map((k) => ({ name: kindName(k.key), value: k.value, text: count(k.value), color: KINDS[k.key]?.color }))} /></Panel>}
        <Panel title="Next shifts">{f.shifts.length ? <ul className="divide-y text-sm">{f.shifts.map((s) => <li key={s.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span className="font-medium">{dayTitle(s.day)}</span><span className="figure text-soft">{minuteText(s.from)} to {minuteText(s.to)}, {nameOf(s.clinicId)}</span></li>)}</ul> : <p className="text-sm text-soft">No shifts are planned.</p>}</Panel>
        <div className="grid gap-4">
          <Panel title="Contact and licence"><dl><Row label="Email">{m.email || "None"}</Row><Row label="Phone">{m.phone || "None"}</Row><Row label="Licence">{m.licenceNo ? `${m.licenceNo}, until ${dayFull(m.licenceUntil)}` : "Not needed"}</Row></dl></Panel>
          {f.timeOff.length > 0 && <Panel title="Time off"><ul className="divide-y text-sm">{f.timeOff.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"><span>{range(t)}<span className="block text-xs text-soft">{t.reason}</span></span><StateTag of={LEAVE} value={t.status} /></li>)}</ul></Panel>}
        </div>
      </div>
      {open === "edit" && <MemberForm m={m} onClose={() => setOpen(null)} />}
      {open === "off" && <OffForm staffId={m.id} onClose={() => setOpen(null)} />}
    </>
  );
}
const range = (t: TimeOff) => (t.from === t.to ? dayTitle(t.from) : `${dayShort(t.from)} to ${dayShort(t.to)}`);

/* Shifts */
export function Shifts() {
  const { clinics } = useClinics();
  const [week, setWeek] = useParam("week", addDays(monday(today()), 7));
  const [picked, setClinic] = useParam("clinic", "");
  const clinic = picked || clinics[0]?.id || "";
  const from = monday(week);
  const q = api.useWeekQuery({ from, clinic }, { skip: !clinic });
  const [publish, publishing] = api.usePublishWeekMutation();
  const [open, setOpen] = useState<{ shift?: Shift; staffId?: string; day?: string } | null>(null);
  const can = useCan();
  const edit = can("workforce", "edit");
  const clashes = q.data?.shifts.filter((s) => s.clash).length ?? 0;
  return (
    <Section part="Staff" title={q.data ? (clashes ? `${plural(clashes, "shift clashes", "shifts clash")} with something` : q.data.changes ? `${plural(q.data.changes, "change is", "changes are")} not published` : "This week is published") : "Shifts"} note="People see their shifts after you publish the week. Free times for bookings follow the published shifts." action={edit && !!q.data?.changes && <Button size="lg" disabled={publishing.isLoading} onClick={() => act(publish({ from, clinicId: clinic }), "Published")}>Publish the week</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border bg-sheet"><Button variant="ghost" size="icon" aria-label="The week before" onClick={() => setWeek(addDays(from, -7))}><ChevronLeft /></Button><span className="min-w-36 text-center text-sm font-medium">{dayShort(from)} to {dayShort(addDays(from, 6))}</span><Button variant="ghost" size="icon" aria-label="The next week" onClick={() => setWeek(addDays(from, 7))}><ChevronRight /></Button></div>
        <Choices label="Clinic" value={clinic} onChange={setClinic} options={clinics.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      <Load q={q}>{(w) => <Rota w={w} from={from} clinic={clinic} edit={edit} onOpen={setOpen} />}</Load>
      {open && q.data && <ShiftForm {...open} clinicId={clinic} staff={q.data.staff} onClose={() => setOpen(null)} />}
    </Section>
  );
}

function Rota({ w, from, clinic, edit, onOpen }: { w: Week; from: string; clinic: string; edit: boolean; onOpen: (o: { shift?: Shift; staffId?: string; day?: string }) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const people = w.staff.filter((s) => s.active && (s.clinicId === clinic || w.shifts.some((x) => x.staffId === s.id)));
  const jobs = Object.entries(JOBS).filter(([j]) => people.some((s) => s.role === j));
  return (
    <div className="overflow-x-auto rounded-xl border bg-sheet" tabIndex={0} role="region" aria-label="Shifts of the week">
      <table className="w-full min-w-[62rem] table-fixed text-sm">
        <thead><tr className="border-b"><th scope="col" className="w-52 p-3 text-left text-xs font-medium text-soft">{plural(people.length, "person", "people")}</th>{days.map((d) => { const shut = w.closed.find((c) => c.day === d); return <th key={d} scope="col" className={cn("p-2 text-left font-medium", d === today() && "text-green")}>{WEEKDAYS[weekday(d)]}, {dayShort(d)}<span className="block text-xs font-normal text-soft">{shut ? shut.reason : `${w.shifts.filter((s) => s.day === d).length} work`}</span></th>; })}</tr></thead>
        {jobs.map(([job, name]) => (
          <tbody key={job}>
            <tr className="border-b bg-muted"><th scope="rowgroup" colSpan={days.length + 1} className="px-3 py-1.5 text-left text-xs font-medium text-soft">{name}</th></tr>
            {people.filter((s) => s.role === job).map((s) => {
              const mine = w.shifts.filter((x) => x.staffId === s.id);
              const hours = mine.reduce((n, x) => n + x.to - x.from, 0) / 60;
              return (
                <tr key={s.id} className="border-b last:border-0">
                  <th scope="row" className="p-3 text-left font-normal"><span className="block truncate font-medium">{s.name}</span><span className={cn("text-xs", hours > 45 ? "font-medium text-warn-ink" : "text-soft")}>{hours ? `${hours} hours` : "No shifts"}</span></th>
                  {days.map((d) => {
                    const x = mine.find((y) => y.day === d);
                    const off = w.off.find((o) => o.staffId === s.id && o.status === "YES" && o.from <= d && o.to >= d);
                    const past = d < today();
                    if (x) return <td key={d} className="p-1"><button type="button" disabled={!edit || past} onClick={() => onOpen({ shift: x })} title={x.clash || undefined} className={cn("ring-focus figure block w-full rounded-md border px-2 py-1.5 text-left text-xs leading-4 enabled:hover:brightness-95", x.clash ? "border-bad bg-bad-soft text-bad-ink" : x.published ? "border-transparent bg-mint" : "border-dashed border-green bg-sheet")}><span className="block">{minuteText(x.from).replace(":00", "")} to</span><span className="block">{minuteText(x.to).replace(":00", "")}</span>{x.clash && <span className="mt-0.5 block truncate font-medium">{x.clash}</span>}</button></td>;
                    if (off) return <td key={d} className="p-1"><span className="hatch block rounded-md px-2 py-3 text-xs text-soft">{off.reason}</span></td>;
                    return <td key={d} className="p-1">{edit && !past && !w.closed.some((c) => c.day === d) && <button type="button" aria-label={`Add a shift for ${s.name} on ${dayLong(d)}`} onClick={() => onOpen({ staffId: s.id, day: d })} className="ring-focus grid h-11 w-full place-items-center rounded-md text-quiet hover:bg-muted hover:text-ink"><Plus className="size-4" aria-hidden /></button>}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t p-3 text-xs text-soft"><li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-mint" />Published</li><li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm border border-dashed border-green" />Not published</li><li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm border border-bad bg-bad-soft" />Clashes</li><li className="flex items-center gap-1.5"><span aria-hidden className="hatch size-3 rounded-sm" />Off</li></ul>
    </div>
  );
}

function ShiftForm({ shift, staffId, day, clinicId, staff, onClose }: { shift?: Shift; staffId?: string; day?: string; clinicId: string; staff: StaffMember[]; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSaveShiftMutation();
  const [drop, dropping] = api.useDropShiftMutation();
  const { values, set, text } = useForm({ staffId: shift?.staffId ?? staffId ?? "", day: shift?.day ?? day ?? "", from: minuteInput(shift?.from ?? 480), to: minuteInput(shift?.to ?? 990) });
  return (
    <FormDialog open onClose={onClose} title={shift ? "Change the shift" : "Add a shift"} note={`${dayLong(values.day)}. People see it after you publish the week.`} submit={shift ? "Save" : "Add"} busy={isLoading} error={otherError(error, ["staffId", "day", "from", "to"])} onSubmit={async () => { if ("data" in (await save({ id: shift?.id ?? "", staffId: values.staffId, clinicId: shift?.clinicId ?? clinicId, day: values.day, from: minuteOfInput(values.from), to: minuteOfInput(values.to) }))) onClose(); }}>
      {shift?.clash && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{shift.clash}</p>}
      <PickField label="Who" value={values.staffId} onChange={(v) => set("staffId", v)} error={errorOf(error, "staffId") ?? errorOf(error, "day")} options={staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} />
      <div className="grid grid-cols-2 gap-3"><TextField label="From" type="time" step={900} error={errorOf(error, "from")} {...text("from")} /><TextField label="To" type="time" step={900} error={errorOf(error, "to")} {...text("to")} /></div>
      {shift && <Button type="button" variant="destructive" className="justify-self-start" disabled={dropping.isLoading} onClick={async () => { if (await act(drop(shift.id), "Shift removed")) onClose(); }}>Remove the shift</Button>}
    </FormDialog>
  );
}

/* Time off */
export function TimeOffPage() {
  const [clinic, setClinic] = useParam("clinic", "");
  const q = api.useTimeOffQuery(clinic);
  const [decide, { isLoading }] = api.useDecideTimeOffMutation();
  const [asking, setAsking] = useState(false);
  const { nameOf } = useClinics();
  const can = useCan();
  const edit = can("workforce", "edit");
  const asked = q.data?.rows.filter((r) => r.status === "ASKED") ?? [];
  const row = (t: TimeOff) => (
    <li key={t.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-3 py-2.5 text-sm last:border-0 sm:px-4">
      <Person name={t.staffName} sub={`${t.title}, ${nameOf(t.clinicId)}`} className="min-w-0 flex-1 basis-52" />
      <span className="basis-44"><span className="block font-medium">{range(t)}</span><span className="text-xs text-soft">{t.reason}</span></span>
      {t.status === "ASKED" ? <>
        <span className={cn("basis-36 text-xs", t.booked ? "font-medium text-warn-ink" : "text-soft")}>{t.booked ? `${plural(t.booked, "visit is", "visits are")} booked` : "No visits are booked"}</span>
        {edit ? <span className="flex gap-1.5"><Button disabled={isLoading || t.booked > 0} title={t.booked ? "Move the visits first" : undefined} onClick={() => act(decide({ id: t.id, yes: true }), `${t.staffName} has time off`)}>Approve</Button><Button variant="outline" disabled={isLoading} onClick={() => act(decide({ id: t.id, yes: false }), "Declined")}>Decline</Button></span> : <StateTag of={LEAVE} value={t.status} />}
      </> : <span className="flex items-center gap-3"><span className="text-xs text-soft">{t.decidedBy && `by ${t.decidedBy}`}</span><StateTag of={LEAVE} value={t.status} /></span>}
    </li>
  );
  return (
    <Section part="Staff" title={q.data ? (asked.length ? `${plural(asked.length, "request waits", "requests wait")} for an answer` : "No request waits for an answer") : "Time off"} action={<><ClinicFilter value={clinic} onChange={setClinic} />{edit && <Button size="lg" onClick={() => setAsking(true)}><Plus />Add time off</Button>}</>}>
      <Load q={q}>
        {(d) => {
          const rest = d.rows.filter((r) => r.status !== "ASKED");
          return <div className="grid gap-6">{asked.length > 0 && <ul className="overflow-hidden rounded-xl border bg-sheet">{asked.map(row)}</ul>}{rest.length > 0 && <section><h2 className="mb-2 font-semibold">Decided</h2><ul className="overflow-hidden rounded-xl border bg-sheet">{rest.map(row)}</ul></section>}{!d.rows.length && <Empty title="Nobody asked for time off" />}</div>;
        }}
      </Load>
      {asking && <OffForm onClose={() => setAsking(false)} />}
    </Section>
  );
}
function OffForm({ staffId, onClose }: { staffId?: string; onClose: () => void }) {
  const staff = api.useStaffQuery({ q: "", role: "", clinic: "" }, { skip: !!staffId });
  const [ask, { isLoading, error }] = api.useAskTimeOffMutation();
  const { values, set, text } = useForm({ staffId: staffId ?? "", from: addDays(today(), 14), to: addDays(today(), 18), reason: "" });
  return (
    <FormDialog open onClose={onClose} title="Ask for time off" note="A manager says yes or no. Shifts on these days are taken out after a yes." submit="Ask" busy={isLoading} error={otherError(error, ["from", "to", "reason"])} onSubmit={async () => { if ("data" in (await ask(values))) onClose(); }}>
      {!staffId && <PickField label="Who" value={values.staffId} onChange={(v) => set("staffId", v)} options={(staff.data?.rows ?? []).filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} />}
      <div className="grid grid-cols-2 gap-3"><TextField label="First day" type="date" error={errorOf(error, "from")} {...text("from")} /><TextField label="Last day" type="date" error={errorOf(error, "to")} {...text("to")} /></div>
      <TextField label="Reason" error={errorOf(error, "reason")} {...text("reason")} />
    </FormDialog>
  );
}
