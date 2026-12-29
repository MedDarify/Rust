"use client";

import { Check as Tick, CircleAlert, Minus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Empty, Load, PersonMark, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { act } from "@/lib/act";
import { share } from "@/lib/format";
import { DRIVER, named, SERVICE } from "@/lib/names";
import { addDays, today } from "@/lib/time";
import type { Check, Driver, Vehicle } from "@/lib/types";
import { api } from "@/store/api";

const SIGN = { OK: [Tick, "bg-good-soft text-good", "fine"], WARN: [TriangleAlert, "bg-warn-soft text-warn-ink", "look at it"], BAD: [CircleAlert, "bg-bad-soft text-bad-ink", "not good"], WAIT: [Minus, "bg-well text-soft", "no"] } as const;
/** A list of checks, each with its sign. */
export function Checks({ checks, className }: { checks: Check[]; className?: string }) {
  return (
    <ul className={cn("grid", className)}>
      {checks.map((c) => {
        const [Icon, look, word] = SIGN[c.state as keyof typeof SIGN] ?? SIGN.WAIT;
        return <li key={c.label} className="flex items-center gap-2.5 border-b py-2.5 text-[0.8125rem] last:border-0"><span className={cn("grid size-5 shrink-0 place-items-center rounded-full", look)}><Icon className="size-3" aria-hidden /><span className="sr-only">{word}</span></span><span className="font-medium">{c.label}</span><span className="figure ml-auto text-right text-soft">{c.note}</span></li>;
      })}
    </ul>
  );
}

const WORKSHOPS = ["Aïn Sebaâ Truck Service", "Tangier Diesel", "Atlas Workshop, Marrakech", "Kénitra Fleet Care"];
export function ServiceDialog({ vehicle, kind = "SERVICE", onClose }: { vehicle: Vehicle; kind?: string; onClose: () => void }) {
  const { values: v, set, text } = useForm({ kind, workshop: WORKSHOPS[0], day: addDays(today(), 2), time: "08:00", note: "" });
  const [plan, { isLoading, error }] = api.usePlanServiceMutation();
  return (
    <FormDialog open onClose={onClose} title={`Plan the workshop for ${vehicle.id}`} note="When it is done, the wear of this part starts again from zero." submit="Book the workshop" busy={isLoading} error={otherError(error, ["kind", "day"])} onSubmit={async () => { if (await act(plan({ id: vehicle.id, ...v }), "The workshop is booked")) onClose(); }}>
      <PickField label="What has to be done?" value={v.kind} onChange={(x) => set("kind", x)} options={Object.entries(SERVICE).filter(([k]) => k !== "FRIDGE" || vehicle.cold).map(([value, label]) => ({ value, label }))} error={errorOf(error, "kind")} />
      <PickField label="Workshop" value={v.workshop} onChange={(x) => set("workshop", x)} options={WORKSHOPS.map((w) => ({ value: w, label: w }))} />
      <div className="grid grid-cols-2 gap-3"><TextField label="Day" type="date" min={today()} {...text("day")} error={errorOf(error, "day")} /><TextField label="Time" type="time" step={900} {...text("time")} /></div>
      <TextField label="Note for the workshop" {...text("note")} maxLength={200} />
    </FormDialog>
  );
}

/** Who gets this truck next. The best ones without a truck come first. */
export function HandOverDialog({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const q = api.useDriversQuery({});
  const [word, setWord] = useState("");
  const [picked, setPicked] = useState("");
  const [reason, setReason] = useState("New shift plan");
  const [give, { isLoading, error }] = api.useHandOverMutation();
  const fits = (d: Driver) => !vehicle.cold || d.cold;
  const list = (q.data?.drivers ?? []).filter((d) => d.id !== vehicle.driverId && `${d.name} ${d.home} ${d.id}`.toLowerCase().includes(word.toLowerCase())).sort((a, b) => Number(fits(b)) - Number(fits(a)) || Number(!!a.vehicleId) - Number(!!b.vehicleId) || Number(b.state === "READY") - Number(a.state === "READY") || Number(b.home === vehicle.home) - Number(a.home === vehicle.home) || b.onTime - a.onTime);
  const who = list.find((d) => d.id === picked);
  return (
    <FormDialog open onClose={onClose} title={`Hand over ${vehicle.id}`} note={vehicle.driver ? `${vehicle.driver} has it now, and is without a truck afterwards.` : "It has no driver at the moment."} submit={who ? `Give it to ${who.name.split(" ")[0]}` : "Pick a driver"} busy={isLoading} error={otherError(error, [])} onSubmit={async () => { if (picked && (await act(give({ id: vehicle.id, driverId: picked, reason }), `${vehicle.id} belongs to ${who?.name} now`))) onClose(); }}>
      <SearchField label="Driver or town" value={word} onChange={setWord} />
      <Load q={q} rows={1}>
        {() => (
          <div role="radiogroup" aria-label="Driver" className="quiet-scroll -mx-1 grid max-h-72 gap-1.5 overflow-y-auto px-1">
            {list.slice(0, 30).map((d) => (
              <button key={d.id} type="button" role="radio" aria-checked={picked === d.id} disabled={!fits(d)} onClick={() => setPicked(d.id)} className={cn("ring-focus flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[0.8125rem] disabled:opacity-55", picked === d.id && "border-[var(--c1)] bg-tint")}>
                <PersonMark name={d.name} className="size-8" />
                <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{d.name}</span><span className="block truncate text-xs text-soft">{d.home}, {share(d.onTime)} on time</span></span>
                {!fits(d) ? <Tag tone="warn">no fridge training</Tag> : d.vehicleId ? <Tag>has {d.vehicleId}</Tag> : <Tag tone="lime">free</Tag>}
              </button>
            ))}
            {!list.length && <Empty title="Nobody fits" className="py-6" />}
          </div>
        )}
      </Load>
      <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} />
    </FormDialog>
  );
}

/** The next load for one driver, from what still has nobody. */
export function NextLoadDialog({ driver, onClose }: { driver: Driver; onClose: () => void }) {
  const q = api.useShipmentsQuery({ state: "OPEN", size: 50 });
  const [picked, setPicked] = useState("");
  const [assign, { isLoading, error }] = api.useAssignMutation();
  const all = [...(q.data?.shipments ?? [])].sort((a, b) => Number(b.pickup.city === driver.near) - Number(a.pickup.city === driver.near) || a.leavesAt.localeCompare(b.leavesAt));
  return (
    <FormDialog open onClose={onClose} title={`The next load for ${driver.name.split(" ")[0]}`} note={`${driver.near ? `Near ${driver.near}. ` : ""}Loads without a driver, the closest pickup first.`} submit={picked ? `Give ${picked}` : "Pick a load"} busy={isLoading} error={otherError(error, [])} onSubmit={async () => { if (picked && (await act(assign({ id: picked, driverId: driver.id }), `${driver.name} takes ${picked}`))) onClose(); }}>
      <Load q={q} rows={1}>
        {() => (
          <div role="radiogroup" aria-label="Load" className="grid gap-1.5">
            {all.slice(0, 8).map((s) => {
              const no = s.cold && !driver.cold;
              return (
                <button key={s.id} type="button" role="radio" aria-checked={picked === s.id} disabled={no} onClick={() => setPicked(s.id)} className={cn("ring-focus rounded-xl border px-3 py-2.5 text-left text-[0.8125rem] disabled:opacity-55", picked === s.id && "border-[var(--c1)] bg-tint")}>
                  <span className="flex justify-between gap-2"><span className="font-medium">{s.pickup.city} to {s.drop.city}</span><span className="figure text-soft">{s.id}</span></span>
                  <span className="mt-0.5 flex justify-between gap-2 text-xs text-soft"><span>{s.customer}, {s.pallets} pallets</span><span>{no ? "needs a fridge" : s.pickup.city === driver.near ? "starts right here" : ""}</span></span>
                </button>
              );
            })}
            {!all.length && <Empty title="Every load has a driver" className="py-6" />}
          </div>
        )}
      </Load>
    </FormDialog>
  );
}
export const stateWord = (d: Driver) => named(DRIVER, d.state).name;
