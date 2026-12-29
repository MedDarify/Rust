"use client";

import { Ban, Boxes, CircleDollarSign, Coins, Microscope, Pause, Play, Route, ScrollText, Send, Timer, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { PairBars } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Empty, Figure, Figures, Load, PageHead, Panel, Row, StateTag, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { History } from "@/components/shared/history";
import { MachinePicture, Progress } from "@/components/shared/pieces";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { amount, count, plural, share, usd, usdShort } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { INSPECTION_KINDS, INSPECTIONS, picks, PRIORITIES, SEVERITIES, STEPS, WORK } from "@/lib/names";
import { clock, date, dayShort, length, MINUTE, shortDate } from "@/lib/time";
import type { Cost, Operation, WorkOrderDetail } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { Late, LinkRow } from "./production";

export function WorkOrderPage({ id }: { id: string }) {
  const q = api.useWorkOrderQuery(id, POLL);
  api.useLiveQuery(undefined, { skip: !useCan()("floor") });
  return <><BackLink href="/app/production">Work orders</BackLink><Load q={q}>{(d) => <Detail d={d} />}</Load></>;
}

const COSTS: [keyof Cost, string][] = [["material", "Material"], ["labor", "Labor"], ["machine", "Machines"], ["overhead", "Overhead"]];

function Detail({ d }: { d: WorkOrderDetail }) {
  const can = useCan();
  const w = d.order;
  const [dialog, setDialog] = useState<"hold" | "cancel" | "defect" | null>(null);
  const [move, { isLoading }] = api.useMoveWorkOrderMutation();
  const go = (action: "RELEASE" | "RESUME" | "CANCEL", done: string) => act(move({ id: w.id, action, reason: "" }), done);
  const edit = can("production", "edit");
  const live = !["DONE", "CANCELLED"].includes(w.status);
  const running = d.operations.find((o) => o.status === "RUNNING");
  const made = running ? (running.good + running.scrap) / running.qty : 0;
  const far = w.status === "DONE" ? 1 : (w.stepsDone + made) / Math.max(1, w.steps);
  const short = d.materials.filter((m) => m.issued + m.reserved < m.need && m.available < m.need - m.issued - m.reserved);
  const planned = d.operations.reduce((n, o) => n + (o.status === "DONE" ? o.plannedMinutes : 0), 0);
  const real = d.operations.reduce((n, o) => n + (o.status === "DONE" ? o.actualMinutes : 0), 0);
  return (
    <>
      <PageHead title={<span className="flex flex-wrap items-center gap-3">{w.number}<StateTag of={WORK} value={w.status} />{w.priority !== "NORMAL" && <StateTag of={PRIORITIES} value={w.priority} />}{w.late && <Late />}</span>} note={`${plural(w.qty, "piece")} of ${w.itemName}, due ${date(`${w.due}T12:00:00Z`)}`}>
        {edit && w.status === "PLANNED" && <Button size="lg" disabled={isLoading} onClick={() => go("RELEASE", "Released. The material is reserved.")}><Send />Release</Button>}
        {edit && w.status === "HOLD" && <Button size="lg" disabled={isLoading} onClick={() => go("RESUME", "It goes on")}><Play />Resume</Button>}
        {can("floor", "edit") && ["RUNNING", "RELEASED", "HOLD"].includes(w.status) && <Button size="lg" variant="outline" onClick={() => setDialog("defect")}><TriangleAlert />Report bad parts</Button>}
        {edit && ["RELEASED", "RUNNING"].includes(w.status) && <Button size="lg" variant="outline" onClick={() => setDialog("hold")}><Pause />Hold</Button>}
        {edit && live && <Button size="lg" variant="ghost" onClick={() => setDialog("cancel")}><Ban />Cancel</Button>}
      </PageHead>
      {w.holdReason && w.status === "HOLD" && <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink"><span className="font-medium">On hold.</span> {w.holdReason}</p>}
      {w.status === "PLANNED" && short.length > 0 && <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink"><span className="font-medium">Not enough on the shelf.</span> {short.map((m) => `${m.name}: ${amount(m.need, m.unit)} needed, ${amount(m.available, m.unit)} free`).join(". ")}.</p>}
      <Figures>
        <Figure icon={Route} label="Progress" value={share(far)}>step {Math.min(w.steps, w.stepsDone + 1)} of {w.steps}<Progress value={far} className="mt-2" /></Figure>
        <Figure icon={Boxes} label="Finished parts" value={`${count(w.good)} of ${count(w.qty)}`}>{w.scrap ? `${plural(w.scrap, "part")} scrapped` : "nothing scrapped"}</Figure>
        <Figure icon={Coins} label="Cost so far" value={usdShort(d.actual.total)}>{share(d.actual.total / (d.estimate.total || 1))} of the estimate, {usdShort(d.estimate.total)}</Figure>
        <Figure icon={Timer} label="Machine time" value={length(real * MINUTE)}>{planned ? `${length(planned * MINUTE)} was planned for these steps` : "no step is finished yet"}</Figure>
      </Figures>
      <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[1fr_22rem]">
        <div className="grid min-w-0 gap-3 sm:gap-4">
          <Panel icon={Route} title="Steps"><ol>{d.operations.map((o, i) => <Step key={o.id} o={o} last={i === d.operations.length - 1} open={live && w.status !== "HOLD" && w.status !== "PLANNED"} />)}</ol></Panel>
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
            <Panel icon={CircleDollarSign} title="Cost against estimate" note={w.status === "DONE" ? undefined : "The estimate is for the whole order, the cost is up to now."}>
              <PairBars rows={COSTS.map(([k, name]) => ({ name, estimate: d.estimate[k], actual: d.actual[k] }))} x="name" xText={(v) => v} names={["Estimate", "Real"]} keys={["estimate", "actual"]} format={usd} className="h-52" />
            </Panel>
            <Panel icon={Boxes} title="Material">
              <ul className="grid gap-3.5 text-sm">
                {d.materials.map((m) => (
                  <li key={m.itemId}>
                    <p className="flex justify-between gap-3"><span className="min-w-0 truncate">{can("inventory") ? <LinkRow href={`/app/inventory/${m.itemId}`}>{m.name}</LinkRow> : m.name}</span><span className="figure shrink-0 font-medium">{amount(m.need, m.unit)}</span></p>
                    <Progress className="mt-2" value={(m.issued + m.reserved) / (m.need || 1)} tone={m.issued >= m.need ? "dark" : "lime"} />
                    <p className="mt-1.5 text-xs text-soft">{m.issued >= m.need ? "Taken from the shelf" : m.issued + m.reserved >= m.need ? "Reserved for this order" : `${amount(m.available, m.unit)} free on the shelf`}</p>
                  </li>
                ))}
                {!d.materials.length && <li className="text-soft">The inventory service does not answer right now.</li>}
              </ul>
            </Panel>
          </div>
          {can("quality") && <Quality d={d} />}
        </div>
        <div className="grid min-w-0 gap-3 sm:gap-4">
          <Panel title="Summary">
            <MachinePicture kind="PART" className="mb-3 h-36" />
            <dl>
              <Row label="Product">{w.itemName}<span className="block text-xs font-normal text-soft">{w.sku}</span></Row>
              <Row label="Customer">{w.customer || "For stock"}</Row>
              {w.orderId && <Row label="Order">{can("sales") ? <LinkRow href={`/app/orders/${w.orderId}`}>{w.orderNumber}</LinkRow> : w.orderNumber}</Row>}
              <Row label="Due">{dayShort(w.due)}</Row>
              {w.plannedEnd && live && <Row label="Planned to end"><span className={cn(w.late && "text-bad-ink")}>{shortDate(w.plannedEnd)}, {clock(w.plannedEnd)}</span></Row>}
              {w.finishedAt && <Row label="Finished">{shortDate(w.finishedAt)}</Row>}
              <Row label="Planned on">{shortDate(w.createdAt)}</Row>
            </dl>
          </Panel>
          <Panel icon={ScrollText} title="History"><History target={`work-orders/${w.id}`} /></Panel>
        </div>
      </div>
      {dialog === "hold" && <HoldForm id={w.id} onClose={() => setDialog(null)} />}
      {dialog === "defect" && <DefectForm id={w.id} qty={w.qty} onClose={() => setDialog(null)} />}
      <Confirm open={dialog === "cancel"} onClose={() => setDialog(null)} title={`Cancel ${w.number}?`} action="Cancel the order" busy={isLoading} onConfirm={async () => { await go("CANCEL", `${w.number} is cancelled`); setDialog(null); }}>Its time on the machines and its reserved material become free for other orders.</Confirm>
    </>
  );
}

function Step({ o, last, open }: { o: Operation; last: boolean; open: boolean }) {
  const can = useCan();
  const [report, setReport] = useState(false);
  const [start, { isLoading }] = api.useStartStepMutation();
  const far = (o.good + o.scrap) / o.qty;
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0">
      {!last && <span aria-hidden className={cn("absolute top-8 bottom-0 left-[0.9375rem] w-0.5", o.status === "DONE" ? "bg-ink" : "bg-line")} />}
      <span aria-hidden className={cn("figure relative grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold", o.status === "DONE" ? "bg-ink text-page" : o.status === "RUNNING" ? "bg-lime text-[#1b1b17]" : "bg-well text-soft")}>{o.seq}</span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><p className="font-medium">{o.name}</p>{o.status !== "DONE" && <StateTag of={STEPS} value={o.status} />}<span className="ml-auto text-xs text-soft">{o.status === "DONE" && o.finishedAt ? `done ${shortDate(o.finishedAt)}` : o.status === "RUNNING" && o.startedAt ? `since ${shortDate(o.startedAt)}, ${clock(o.startedAt)}` : `${shortDate(o.plannedStart)}, ${clock(o.plannedStart)}`}</span></div>
        <p className="mt-0.5 text-soft">{can("floor") ? <LinkRow href={`/app/work-centers/${o.centerId}`}>{o.centerName}</LinkRow> : o.centerName}{o.operator && `, ${o.operator}`}. {o.status === "DONE" ? `${length(o.actualMinutes * MINUTE)} of ${length(o.plannedMinutes * MINUTE)} planned` : `${length(o.plannedMinutes * MINUTE)} planned`}</p>
        {(o.status === "RUNNING" || o.status === "DONE") && <div className="mt-2 flex items-center gap-3"><Progress value={far} tone={o.status === "DONE" ? "dark" : "lime"} className="max-w-64 flex-1" /><span className="figure text-xs text-soft">{count(o.good)} good{o.scrap ? `, ${count(o.scrap)} scrap` : ""}, of {count(o.qty)}</span></div>}
        {open && can("floor", "edit") && (o.status === "RUNNING" || o.status === "READY") && (
          <div className="mt-3">{o.status === "READY" ? <Button disabled={isLoading} onClick={() => act(start(o.id), `${o.name} has started`)}><Play />Start</Button> : <Button onClick={() => setReport(true)}>Report parts</Button>}</div>
        )}
      </div>
      {report && <ReportForm o={o} onClose={() => setReport(false)} />}
    </li>
  );
}

function ReportForm({ o, onClose }: { o: Operation; onClose: () => void }) {
  const left = Math.max(0, o.qty - o.good - o.scrap);
  const [send, { isLoading, error }] = api.useReportStepMutation();
  const { values, set, text } = useForm({ good: String(left), scrap: "0", finish: true });
  return (
    <FormDialog open onClose={onClose} title={`Report parts of ${o.number}`} note={`${o.name}. ${plural(left, "part is", "parts are")} left.`} submit="Report" busy={isLoading} error={otherError(error, ["good", "scrap"])}
      onSubmit={async () => (await act(send({ id: o.id, good: Number(values.good || 0), scrap: Number(values.scrap || 0), finish: values.finish }), values.finish ? "Reported. The parts go to the next step." : "Reported")) && onClose()}>
      <div className="grid grid-cols-2 gap-4"><TextField label="Good parts" inputMode="numeric" autoFocus error={errorOf(error, "good")} {...text("good")} /><TextField label="Scrap" inputMode="numeric" error={errorOf(error, "scrap")} {...text("scrap")} /></div>
      <SwitchField label="This step is finished" hint="The next step can start then." checked={values.finish} onChange={(v) => set("finish", v)} />
    </FormDialog>
  );
}
function HoldForm({ id, onClose }: { id: string; onClose: () => void }) {
  const [move, { isLoading, error }] = api.useMoveWorkOrderMutation();
  const { values, text } = useForm({ reason: "" });
  return (
    <FormDialog open onClose={onClose} title="Put it on hold" note="Its steps wait and other orders may go first." submit="Hold" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => { if ("data" in (await move({ id, action: "HOLD", reason: values.reason }))) onClose(); }}>
      <AreaField label="Why" maxLength={200} error={errorOf(error, "reason")} {...text("reason")} />
    </FormDialog>
  );
}
function DefectForm({ id, qty, onClose }: { id: string; qty: number; onClose: () => void }) {
  const [open, { isLoading, error }] = api.useOpenNcrMutation();
  const { values, set, text } = useForm({ title: "", detail: "", qty: "1", severity: "MINOR" });
  return (
    <FormDialog open onClose={onClose} title="Report bad parts" note="Quality decides what happens to them." submit="Report" busy={isLoading} error={otherError(error, ["title", "detail", "qty"])}
      onSubmit={async () => { if ("data" in (await open({ workOrderId: id, title: values.title, detail: values.detail, qty: Number(values.qty), severity: values.severity }))) onClose(); }}>
      <TextField label="What is wrong" placeholder="Bore too wide" autoFocus error={errorOf(error, "title")} {...text("title")} />
      <div className="grid grid-cols-2 gap-4"><TextField label="How many parts" inputMode="numeric" hint={`of ${qty}`} error={errorOf(error, "qty")} {...text("qty")} /><PickField label="How bad" value={values.severity} onChange={(v) => set("severity", v)} options={picks({ MINOR: SEVERITIES.MINOR, MAJOR: SEVERITIES.MAJOR })} /></div>
      <AreaField label="Details" error={errorOf(error, "detail")} {...text("detail")} />
    </FormDialog>
  );
}

function Quality({ d }: { d: WorkOrderDetail }) {
  if (!d.inspections.length && !d.ncrs.length) return <Panel icon={Microscope} title="Quality"><Empty title="Nothing measured yet">Inspections appear when a step that needs one is finished.</Empty></Panel>;
  return (
    <Panel icon={Microscope} title="Quality">
      <ul className="grid gap-x-8 text-sm sm:grid-cols-2">
        {d.inspections.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 border-b py-2.5"><span><span className="font-medium">{i.number}</span> <span className="text-soft">{INSPECTION_KINDS[i.kind]?.toLowerCase()}, {plural(i.measures.length, "measurement")}</span></span>{i.status === "PENDING" ? <LinkRow href="/app/quality">Measure</LinkRow> : <StateTag of={INSPECTIONS} value={i.status} />}</li>)}
        {d.ncrs.map((n) => <li key={n.id} className="flex items-center justify-between gap-3 border-b py-2.5"><span className="min-w-0"><span className="font-medium">{n.number}</span> <span className="text-soft">{n.title}, {plural(n.qty, "part")}</span></span>{n.status === "OPEN" ? <LinkRow href="/app/quality/reports">Decide</LinkRow> : <Tag tone="plain">Closed</Tag>}</li>)}
      </ul>
    </Panel>
  );
}
