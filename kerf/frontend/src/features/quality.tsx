"use client";

import { Check, Gavel, Microscope, Ruler, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Load, StateTag, Tag } from "@/components/shared/bits";
import { FormDialog, otherError, PickField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { plural } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { DISPOSITIONS, INSPECTION_KINDS, INSPECTIONS, picks, SEVERITIES } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Inspection, Measure, Ncr } from "@/lib/types";
import { api } from "@/store/api";
import { LinkRow } from "./production";

const text = (m: Measure) => `${m.nominal} ± ${m.tolerance} ${m.unit}`;
/** The same rule as on the server. Rounded, because 47.02 − 47 is not exactly 0.02 for a computer. */
export const inside = (m: Measure, value: number) => Math.abs(value - m.nominal) <= m.tolerance + 1e-9;

export function Inspections() {
  const can = useCan();
  const [status, setStatus] = useParam<"PENDING" | "PASSED" | "FAILED" | "">("status", "PENDING", ["PENDING", "PASSED", "FAILED", ""]);
  const q = api.useInspectionsQuery(status);
  const [open, setOpen] = useState<Inspection | null>(null);
  return (
    <Section part="Quality" note="The last inspection of a work order finishes it: the parts go into stock and the customer order can ship.">
      <Choices label="Show" value={status} onChange={setStatus} className="mb-4" options={[{ value: "PENDING", label: "To measure" }, { value: "PASSED", label: "Passed" }, { value: "FAILED", label: "Failed" }, { value: "", label: "All" }]} />
      <Load q={q} rows={2}>
        {({ inspections }) => inspections.length ? (
          <ListTable
            label="Inspections" rows={inspections} small={(i) => `${i.itemName}, ${i.workOrder}`}
            columns={[
              { name: "Inspection", cell: (i) => <><span className="block font-medium">{i.number}</span><span className="block text-xs text-soft">{INSPECTION_KINDS[i.kind]}</span></> },
              { name: "Product", from: "md", cell: (i) => <>{i.itemName}<span className="block text-xs text-soft"><LinkRow href={`/app/work-orders/${i.workOrderId}`}>{i.workOrder}</LinkRow></span></> },
              { name: "What to measure", from: "lg", cell: (i) => <span className="text-soft">{i.measures.map((m) => m.name.toLowerCase()).join(", ")}</span> },
              { name: "When", from: "xl", cell: (i) => (i.doneAt ? `${ago(i.doneAt)} by ${i.inspector}` : `waits since ${ago(i.createdAt).replace(" ago", "")}`) },
              { name: "State", right: true, cell: (i) => (i.status === "PENDING" && can("quality", "edit") ? <Button onClick={() => setOpen(i)}><Ruler />Measure</Button> : <button type="button" className="ring-focus rounded-full" onClick={() => setOpen(i)} aria-label={`${i.number}, ${INSPECTIONS[i.status]?.name}, show the values`}><StateTag of={INSPECTIONS} value={i.status} /></button>) },
            ]}
          />
        ) : <Empty title={status === "PENDING" ? "Nothing waits for a measurement" : "No inspection here"}>Inspections appear when a step that needs one is finished.</Empty>}
      </Load>
      {open && <MeasureForm i={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}

/** One line per measurement, with a scale that shows where the value lies between its limits. */
function MeasureForm({ i, onClose }: { i: Inspection; onClose: () => void }) {
  const can = useCan();
  const [record, { isLoading, error }] = api.useRecordInspectionMutation();
  const [values, setValues] = useState<string[]>(i.measures.map((m) => (m.value === undefined ? "" : String(m.value))));
  const edit = i.status === "PENDING" && can("quality", "edit");
  const numbers = values.map((v) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", "."))));
  const all = numbers.every((n) => !Number.isNaN(n));
  const bad = i.measures.filter((m, j) => !Number.isNaN(numbers[j]) && !inside(m, numbers[j])).length;
  return (
    <FormDialog open wide onClose={onClose} last={!edit} title={`${i.number}, ${i.itemName}`} note={`${INSPECTION_KINDS[i.kind]} inspection for ${i.workOrder}${i.inspector ? `, measured by ${i.inspector}` : ""}`} submit={edit ? (all && bad ? "Save as failed" : "Save") : "Close"} busy={isLoading} danger={edit && all && bad > 0}
      error={otherError(error, [])}
      onSubmit={async () => {
        if (!edit) return onClose();
        const saved = await record({ id: i.id, values: numbers });
        if (!("data" in saved) || !saved.data) return;
        if (saved.data.status === "PASSED") toast.success(`${i.number} passed`);
        else toast.warning(`${i.number} failed`, { description: "A quality report is open and the work order waits." });
        onClose();
      }}>
      <ul className="grid gap-3">
        {i.measures.map((m, j) => {
          const v = numbers[j];
          const known = !Number.isNaN(v);
          const ok = known && inside(m, v);
          const at = known ? Math.max(2, Math.min(98, 50 + ((v - m.nominal) / (m.tolerance * 2)) * 50)) : 50;
          return (
            <li key={m.name} className="grid items-center gap-x-4 gap-y-2 rounded-xl bg-muted p-3 sm:grid-cols-[1fr_9rem_9rem_1.5rem]">
              <label htmlFor={`m${j}`} className="text-sm"><span className="font-medium">{m.name}</span><span className="figure block text-xs text-soft">{text(m)}</span></label>
              <span aria-hidden className="relative h-6"><span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-bad/25" /><span className="absolute inset-x-1/4 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-lime-deep" />{known && <span className={cn("absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-sheet transition-[left]", ok ? "bg-ink" : "bg-bad")} style={{ left: `${at}%` }} />}</span>
              <div className="relative"><Input id={`m${j}`} inputMode="decimal" autoFocus={j === 0 && edit} readOnly={!edit} value={values[j]} onChange={(e) => setValues(values.map((x, k) => (k === j ? e.target.value : x)))} className="h-10 bg-sheet pr-11" /><span className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-soft">{m.unit}</span></div>
              <span className="max-sm:hidden">{known && (ok ? <Check className="size-5 text-good" aria-label="Within the limits" /> : <X className="size-5 text-bad-ink" aria-label="Outside the limits" />)}</span>
            </li>
          );
        })}
      </ul>
      {edit && all && <p className={cn("rounded-lg px-3 py-2 text-sm", bad ? "bg-bad-soft text-bad-ink" : "bg-good-soft text-good")}>{bad ? `${plural(bad, "value is", "values are")} outside the limits. Saving opens a quality report and puts the order on hold.` : "All values are within the limits."}</p>}
    </FormDialog>
  );
}

export function Reports() {
  const can = useCan();
  const [status, setStatus] = useParam<"OPEN" | "CLOSED" | "">("status", "OPEN", ["OPEN", "CLOSED", ""]);
  const q = api.useNcrsQuery(status);
  const [closing, setClosing] = useState<Ncr | null>(null);
  return (
    <Section part="Quality" note="A report says what is wrong with parts, and what happens to them.">
      <Choices label="Show" value={status} onChange={setStatus} className="mb-4" options={[{ value: "OPEN", label: "Open" }, { value: "CLOSED", label: "Closed" }, { value: "", label: "All" }]} />
      <Load q={q} rows={2}>
        {({ ncrs }) => ncrs.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {ncrs.map((n) => (
              <li key={n.id} className="lift flex flex-col rounded-xl bg-sheet p-5 text-sm sm:rounded-2xl">
                <p className="flex items-center justify-between gap-2 text-xs text-soft"><span>{n.number}, {ago(n.openedAt)}</span><StateTag of={SEVERITIES} value={n.severity} /></p>
                <h2 className="mt-2 text-base font-semibold">{n.title}</h2>
                <p className="mt-1 text-soft">{n.detail || "No details."}</p>
                <p className="mt-3">{plural(n.qty, "part")} of {n.itemName}, <LinkRow href={`/app/work-orders/${n.workOrderId}`}>{n.workOrder}</LinkRow></p>
                <p className="text-soft">Opened by {n.openedBy}</p>
                <div className="mt-auto pt-4">{n.status === "OPEN" ? (can("quality", "edit") ? <Button onClick={() => setClosing(n)}><Gavel />Decide</Button> : <Tag tone="warn">Waits for quality</Tag>) : <Tag tone="good">{n.disposition ? DISPOSITIONS[n.disposition] : "Closed"}</Tag>}</div>
              </li>
            ))}
          </ul>
        ) : <Empty title={status === "OPEN" ? "No open report" : "No report here"} action={<Microscope className="size-6 text-soft" aria-hidden />}>A failed inspection opens one, and so can anybody on the shop floor.</Empty>}
      </Load>
      {closing && <CloseForm n={closing} onClose={() => setClosing(null)} />}
    </Section>
  );
}
function CloseForm({ n, onClose }: { n: Ncr; onClose: () => void }) {
  const [close, { isLoading, error }] = api.useCloseNcrMutation();
  const { values, set } = useForm({ disposition: "" });
  return (
    <FormDialog open onClose={onClose} title={`Decide about ${n.number}`} note={`${plural(n.qty, "part")} of ${n.itemName}: ${n.title.toLowerCase()}`} submit="Close the report" busy={isLoading} error={error ? otherError(error, []) : undefined} onSubmit={async () => { if ("data" in (await close({ id: n.id, ...values }))) onClose(); }}>
      <PickField label="What happens to the parts" value={values.disposition} onChange={(v) => set("disposition", v)} options={picks(DISPOSITIONS)} />
    </FormDialog>
  );
}
