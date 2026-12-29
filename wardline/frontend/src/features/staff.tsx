"use client";

import { ChevronLeft, ChevronRight, Moon, Plus, Sun, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Load, PageHead, Panel, Person, SearchField, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { STAFF, STATES } from "@/lib/names";
import { addDays, clock, dayTitle, minuteText, shortDate, today, weekday, WEEKDAYS } from "@/lib/time";
import type { ShiftSlot, StaffKind, StaffPerson } from "@/lib/types";
import { api } from "@/store/api";

export function StaffPage() {
  const [tab, setTab] = useParam<"people" | "shifts">("tab", "people", ["people", "shifts"]);
  const [adding, setAdding] = useState(false);
  const edit = useCan()("staff", "edit");
  return (
    <>
      <PageHead title="Staff" note={tab === "people" ? "Who works here, and who is here now." : "Nurses for each ward. The number needed follows the patients in the beds."}>
        <Choices label="View" value={tab} onChange={setTab} options={[{ value: "people", label: "People" }, { value: "shifts", label: "Shifts" }]} />
        {edit && <Button size="lg" onClick={() => setAdding(true)}><UserPlus />Add a person</Button>}
      </PageHead>
      {tab === "people" ? <People edit={edit} /> : <Shifts edit={edit} />}
      {adding && <PersonDialog onClose={() => setAdding(false)} />}
    </>
  );
}

const days = (p: StaffPerson) => (p.workDays.length === 7 ? "Every day" : [...p.workDays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]).join(", "));

function People({ edit }: { edit: boolean }) {
  const q = api.useStaffQuery();
  const [kind, setKind] = useParam<StaffKind | "ALL">("kind", "ALL", ["ALL", "DOCTOR", "NURSE", "TECHNICIAN", "FRONT_DESK"]);
  const [word, setWord] = useParam<string>("q", "");
  const [open, setOpen] = useState<StaffPerson | null>(null);
  return (
    <Load q={q}>
      {(all) => {
        const list = all.filter((p) => (kind === "ALL" || p.kind === kind) && `${p.name} ${p.title} ${p.department} ${p.unit ?? ""}`.toLowerCase().includes(word.trim().toLowerCase()));
        const n = (k: StaffKind) => all.filter((p) => p.kind === k).length;
        return (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Choices label="Job" value={kind} onChange={setKind} options={[{ value: "ALL", label: "Everyone", count: all.length }, { value: "DOCTOR", label: "Doctors", count: n("DOCTOR") }, { value: "NURSE", label: "Nurses", count: n("NURSE") }, { value: "TECHNICIAN", label: "Technicians", count: n("TECHNICIAN") }, { value: "FRONT_DESK", label: "Front desk", count: n("FRONT_DESK") }]} />
              <SearchField label="Name, job or ward" value={word} onChange={setWord} className="w-full sm:w-72" />
            </div>
            {list.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {list.map((p) => (
                  <li key={p.id} className="lift relative flex flex-col gap-3 rounded-2xl bg-sheet p-4 text-sm">
                    <div className="flex items-start justify-between gap-2"><Person name={p.name} sub={p.title} /><Tag tone={STATES[p.state]?.tone}>{STATES[p.state]?.name ?? p.state}</Tag></div>
                    <p className="text-soft">{p.unit ?? p.department}, {p.location}</p>
                    <p className="mt-auto flex justify-between gap-3 text-xs text-soft">
                      {p.kind === "NURSE" ? <><span><b className={cn("figure font-medium", (p.weekHours ?? 0) > p.maxHours ? "text-bad-ink" : "text-ink")}>{p.weekHours ?? 0} h</b> in 7 days, limit {p.maxHours}</span><span>{p.nextShift ? `Next ${shortDate(p.nextShift)}` : "No shift planned"}</span></> : <><span>{days(p)}</span><span>{p.visitsToday === null ? `${minuteText(p.startMinute)} to ${minuteText(p.endMinute)}` : `${plural(p.visitsToday, "visit")} today`}</span></>}
                    </p>
                    {edit && <button type="button" onClick={() => setOpen(p)} aria-label={`Change ${p.name}`} className="ring-focus absolute inset-0 rounded-2xl" />}
                  </li>
                ))}
              </ul>
            ) : <Empty title="Nobody matches" className="bg-sheet">Try another name or job.</Empty>}
            {open && <HoursDialog p={open} onClose={() => setOpen(null)} />}
          </>
        );
      }}
    </Load>
  );
}

const timeOf = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minutesOf = (t: string, end = false) => { const [h, m] = t.split(":").map(Number); const n = h * 60 + m; return end && n === 0 ? 1440 : n; };

function DayPick({ value, onChange, error }: { value: number[]; onChange: (v: number[]) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Days</legend>
      <div className="grid grid-cols-7 gap-1.5">{[1, 2, 3, 4, 5, 6, 0].map((d) => { const on = value.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])} className={cn("ring-focus h-10 rounded-full text-sm", on ? "bg-bar text-white" : "bg-muted")}>{WEEKDAYS[d]}</button>; })}</div>
      {error && <p role="alert" className="mt-1.5 text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}

function PersonDialog({ onClose }: { onClose: () => void }) {
  const { data: lists } = api.useListsQuery();
  const [add, { isLoading, error }] = api.useAddStaffMutation();
  const { values: v, text, set } = useForm({ name: "", kind: "DOCTOR" as StaffKind, title: "", departmentId: "", locationId: "", unitId: "", workDays: [1, 2, 3, 4, 5] as number[], start: "09:00", end: "17:00", maxHours: "48" });
  const nurse = v.kind === "NURSE";
  const err = (f: string) => errorOf(error, f);
  const unit = lists?.units.find((u) => u.id === v.unitId);
  return (
    <FormDialog open wide onClose={onClose} title="Add a person" submit="Add" busy={isLoading} error={otherError(error, ["name", "kind", "title", "departmentId", "locationId", "unitId", "workDays", "startMinute", "endMinute", "maxHours"])} onSubmit={async () => {
      // A nurse belongs to a ward, and the ward already knows its department and location.
      const place = nurse ? { departmentId: unit?.departmentId ?? v.departmentId, locationId: unit?.locationId ?? v.locationId, unitId: v.unitId || null } : { departmentId: v.departmentId, locationId: v.locationId, unitId: null };
      if (nurse && !unit) return void toast.error("Pick the ward this nurse belongs to.");
      if ("data" in (await add({ name: v.name, kind: v.kind, title: v.title, ...place, workDays: nurse ? [] : v.workDays, startMinute: minutesOf(v.start), endMinute: minutesOf(v.end, true), maxHours: Number(v.maxHours) }))) { toast.success(`Added ${v.name}`); onClose(); }
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoFocus error={err("name")} {...text("name")} />
        <PickField label="Job" value={v.kind} onChange={(k) => set("kind", k as StaffKind)} options={Object.entries(STAFF).map(([value, label]) => ({ value, label }))} error={err("kind")} />
        <TextField label="Job title" placeholder={nurse ? "Registered nurse" : "Cardiologist"} error={err("title")} {...text("title")} />
        {nurse ? <PickField label="Ward" value={v.unitId} onChange={(x) => set("unitId", x)} options={(lists?.units ?? []).map((u) => ({ value: u.id, label: u.name }))} error={err("unitId")} /> : <PickField label="Department" value={v.departmentId} onChange={(x) => set("departmentId", x)} options={(lists?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))} error={err("departmentId")} />}
        {!nurse && <PickField label="Location" value={v.locationId} onChange={(x) => set("locationId", x)} options={(lists?.locations ?? []).map((l) => ({ value: l.id, label: l.name }))} error={err("locationId")} />}
        {nurse && <TextField label="Most hours in a week" inputMode="numeric" error={err("maxHours")} {...text("maxHours")} />}
      </div>
      {!nurse && <><DayPick value={v.workDays} onChange={(d) => set("workDays", d)} error={err("workDays")} /><div className="grid grid-cols-2 gap-4"><TextField label="From" type="time" error={err("startMinute")} {...text("start")} /><TextField label="To" type="time" error={err("endMinute")} {...text("end")} /></div></>}
    </FormDialog>
  );
}

function HoursDialog({ p, onClose }: { p: StaffPerson; onClose: () => void }) {
  const [update, { isLoading, error }] = api.useUpdateStaffMutation();
  const [leaving, setLeaving] = useState(false);
  const { values: v, text, set } = useForm({ workDays: p.workDays, start: timeOf(p.startMinute), end: timeOf(p.endMinute), maxHours: String(p.maxHours) });
  const nurse = p.kind === "NURSE";
  if (leaving) return <Confirm open onClose={() => setLeaving(false)} title={`Remove ${p.name}?`} action="Remove" busy={isLoading} onConfirm={async () => { if (await act(update({ id: p.id, active: false }), `${p.name} is removed`)) onClose(); else setLeaving(false); }}>They leave the staff list and lose the shifts that are planned. Their past visits stay.</Confirm>;
  return (
    <FormDialog open onClose={onClose} title={p.name} note={`${p.title}, ${p.unit ?? p.department}`} submit="Save" busy={isLoading} error={otherError(error, ["workDays", "startMinute", "endMinute", "maxHours"])} onSubmit={async () => {
      if ("data" in (await update({ id: p.id, ...(nurse ? { maxHours: Number(v.maxHours) } : { workDays: v.workDays, startMinute: minutesOf(v.start), endMinute: minutesOf(v.end, true) }) }))) { toast.success("Saved"); onClose(); }
    }}>
      {nurse ? <TextField label="Most hours in a week" inputMode="numeric" hint="The workforce agent never suggests more." error={errorOf(error, "maxHours")} {...text("maxHours")} /> : <><DayPick value={v.workDays} onChange={(d) => set("workDays", d)} error={errorOf(error, "workDays")} /><div className="grid grid-cols-2 gap-4"><TextField label="From" type="time" error={errorOf(error, "startMinute")} {...text("start")} /><TextField label="To" type="time" error={errorOf(error, "endMinute")} {...text("end")} /></div></>}
      <Button type="button" variant="destructive" className="justify-self-start" onClick={() => setLeaving(true)}>Remove from the staff</Button>
    </FormDialog>
  );
}

function Shifts({ edit }: { edit: boolean }) {
  const [from, setFrom] = useState(today());
  const q = api.useShiftsQuery(from);
  const [open, setOpen] = useState<{ ward: string; slot: ShiftSlot } | null>(null);
  return (
    <>
      <div className="mb-4 flex items-center gap-1.5"><Button variant="outline" size="icon-lg" aria-label="A week earlier" onClick={() => setFrom(addDays(from, -7))}><ChevronLeft /></Button><Button variant="outline" size="lg" onClick={() => setFrom(today())}>This week</Button><Button variant="outline" size="icon-lg" aria-label="A week later" onClick={() => setFrom(addDays(from, 7))}><ChevronRight /></Button><p className="ml-2 text-sm text-soft">{dayTitle(from)} to {dayTitle(addDays(from, 6))}</p></div>
      <Load q={q}>
        {(w) => {
          if (!w.wards.length) return <Empty title="No wards yet" className="bg-sheet">An admin can add wards in the settings.</Empty>;
          const ward = w.wards.find((x) => x.id === open?.ward);
          const slot = ward?.slots.find((s) => s.startsAt === open?.slot.startsAt);
          return (
            <>
              <Panel className="p-2 sm:p-4">
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Shifts by ward and day">
                  <table className="w-full min-w-[56rem] border-separate border-spacing-1 text-sm">
                    <thead><tr><th scope="col" className="w-44 px-2 py-2 text-left text-xs font-medium text-soft">Ward</th>{w.days.map((d) => <th key={d} scope="col" className={cn("py-2 text-xs font-medium", d === today() ? "text-good" : "text-soft")}>{WEEKDAYS[weekday(d)]} {Number(d.slice(8))}</th>)}</tr></thead>
                    <tbody>
                      {w.wards.map((x) => (
                        <tr key={x.id}>
                          <th scope="row" className="px-2 py-1 text-left font-medium">{x.name}<span className="block text-xs font-normal text-soft">{plural(x.patients, "patient")}, {x.need} per shift</span></th>
                          {w.days.map((d) => (
                            <td key={d}><div className="grid gap-1">{x.slots.filter((s) => s.day === d).map((s) => {
                              const short = Math.max(0, x.need - s.nurses.length);
                              const past = Date.parse(s.endsAt) < Date.parse(`${today()}T00:00:00Z`);
                              const Icon = s.name === "DAY" ? Sun : Moon;
                              return <button key={s.name} type="button" onClick={() => setOpen({ ward: x.id, slot: s })} aria-label={`${x.name}, ${dayTitle(d)}, ${s.name === "DAY" ? "day" : "night"} shift: ${s.nurses.length} of ${x.need} nurses`} className={cn("ring-focus figure flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-medium hover:brightness-95", short && !past ? "bg-warn-soft text-warn-ink ring-1 ring-warn/60 ring-inset" : "bg-brand-soft text-good", past && "opacity-50")}><Icon className="size-3.5" aria-hidden />{s.nurses.length}/{x.need}</button>;
                            })}</div></td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="flex flex-wrap gap-x-5 gap-y-1 px-2 pt-3 text-xs text-soft"><span className="flex items-center gap-1.5"><Sun className="size-3.5" aria-hidden />Day shift</span><span className="flex items-center gap-1.5"><Moon className="size-3.5" aria-hidden />Night shift</span><span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[4px] bg-warn-soft ring-1 ring-warn/60 ring-inset" />Not enough nurses</span></p>
              </Panel>
              {ward && slot && <ShiftDialog ward={ward} slot={slot} edit={edit} onClose={() => setOpen(null)} />}
            </>
          );
        }}
      </Load>
    </>
  );
}

function ShiftDialog({ ward, slot, edit, onClose }: { ward: { id: string; name: string; need: number }; slot: ShiftSlot; edit: boolean; onClose: () => void }) {
  const [add, adding] = api.useAddShiftMutation();
  const [remove, removing] = api.useRemoveShiftMutation();
  const { data: free } = api.useFreeNursesQuery({ day: slot.day, name: slot.name, unitId: ward.id }, { skip: !edit });
  const busy = adding.isLoading || removing.isLoading;
  return (
    <FormDialog open last onClose={onClose} title={ward.name} note={`${dayTitle(slot.day)}, ${clock(slot.startsAt)} to ${clock(slot.endsAt)}. ${slot.nurses.length} of ${ward.need} nurses.`} submit="Done" busy={false} onSubmit={onClose}>
      {slot.nurses.length ? <ul className="grid gap-1.5">{slot.nurses.map((n) => <li key={n.shiftId} className="flex items-center justify-between rounded-xl bg-muted p-2 pr-2.5 text-sm"><Person name={n.name} />{edit && <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label={`Take ${n.name} off this shift`} onClick={() => act(remove(n.shiftId), `${n.name} is off this shift`)}><X /></Button>}</li>)}</ul> : <p className="text-sm text-soft">Nobody is planned.</p>}
      {edit && free && (
        <div>
          <p className="mb-2 text-sm font-medium">{free.length ? "Can take it" : "Nobody can take it"}</p>
          {free.length ? <ul className="grid max-h-56 gap-1 overflow-y-auto">{free.slice(0, 12).map((n) => <li key={n.id} className="flex items-center justify-between gap-3 rounded-xl p-1.5 text-sm"><Person name={n.name} sub={`${n.own ? "Works on this ward" : "Another ward"}, ${n.hours} h this week with it`} /><Button type="button" variant="outline" disabled={busy} onClick={() => act(add({ staffId: n.id, unitId: ward.id, day: slot.day, name: slot.name }), `${n.name} takes the shift`)}><Plus />Add</Button></li>)}</ul> : <p className="text-sm text-soft">Everyone is planned, needs rest, or has reached the weekly limit.</p>}
        </div>
      )}
    </FormDialog>
  );
}
