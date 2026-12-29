"use client";

import { CircleCheck, Clock3, FlaskConical, Signature, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Figure, Figures, Load, PageHead, Pager, Person, Row, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, otherError, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act } from "@/lib/act";
import { count } from "@/lib/format";
import { useCalm, useCan, useParam } from "@/lib/hooks";
import { LABS } from "@/lib/names";
import { ago, clock, day } from "@/lib/time";
import type { LabOrder, LabShow } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { LabDialog } from "./lab-forms";

export function LabsPage() {
  const [show, setShow] = useParam<LabShow>("show", "open", ["open", "sign", "all"]);
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim());
  const filter = `${show}|${calm}`;
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const list = api.useLabsQuery({ show, q: calm, page }, POLL);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const edit = useCan()("clinical", "edit");
  const c = list.data?.counts;
  const open = list.data?.orders.find((o) => o.id === openId);
  return (
    <>
      <PageHead title="Labs" note="From the order to the signature.">{edit && <Button size="lg" onClick={() => setAdding(true)}><FlaskConical />Order a test</Button>}</PageHead>
      {c && (
        <Figures className="mb-5">
          <Figure label="On the way" icon={FlaskConical} value={count(c.open)} />
          <Figure label="To sign" icon={Signature} value={count(c.sign)} />
          <Figure label="Urgent and open" icon={TriangleAlert} value={count(c.urgent)} />
          <Figure label="Order to result" icon={Clock3} value={c.hours === null ? "No data" : `${Math.round(c.hours * 10) / 10} h`}>usual time</Figure>
        </Figures>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Choices label="Which orders" value={show} onChange={setShow} options={[{ value: "open", label: "On the way", count: c?.open }, { value: "sign", label: "To sign", count: c?.sign }, { value: "all", label: "All", count: c?.all }]} />
        <SearchField label="Patient or test" value={q} onChange={setQ} className="w-full sm:w-72" />
      </div>
      <Load q={list}>
        {(d) => d.orders.length ? (
          <>
            <ul className="lift rounded-xl bg-sheet p-2 sm:rounded-2xl sm:p-3">
              {d.orders.map((o) => (
                <li key={o.id} className="border-b last:border-0">
                  <button type="button" onClick={() => setOpenId(o.id)} className="ring-focus grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-xl px-2.5 py-3 text-left text-sm hover:bg-muted md:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_minmax(0,1fr)_9rem]">
                    <Person name={o.patient} sub={<>{o.number}<span className="md:hidden">, {o.test}</span></>} />
                    <span className="hidden min-w-0 md:block"><span className="block truncate font-medium">{o.test}</span><span className="block truncate text-xs text-soft">{o.orderedBy}, {ago(o.orderedAt)}</span></span>
                    <span className="hidden md:block"><Value o={o} /></span>
                    <span className="flex flex-col items-end gap-1"><Tag tone={LABS[o.status].tone}>{LABS[o.status].name}</Tag>{o.priority === "URGENT" && o.status !== "SIGNED" && <span className="text-xs font-medium text-bad-ink">Urgent</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Pager page={d.page} pages={d.pages} onChange={(n) => setAt({ filter, page: n })} />
          </>
        ) : <Empty title={calm ? `Nothing matches “${calm}”` : show === "sign" ? "Every result is signed" : "Nothing is on the way"} className="bg-sheet">{calm ? "Try the name of the patient or the test." : "New orders show up here."}</Empty>}
      </Load>
      {adding && <LabDialog onClose={() => setAdding(false)} />}
      {open && <OrderSheet key={`${open.id}${open.status}`} o={open} edit={edit} onClose={() => setOpenId(null)} />}
    </>
  );
}

function Value({ o }: { o: LabOrder }) {
  if (o.value === null) return <span className="text-soft">No result yet</span>;
  return <span className={cn("figure font-medium", o.flag !== "normal" && "text-bad-ink")}>{o.value} {o.unit}{o.flag !== "normal" && <span className="block text-xs font-normal">Too {o.flag}</span>}</span>;
}

function OrderSheet({ o, edit, onClose }: { o: LabOrder; edit: boolean; onClose: () => void }) {
  const [advance, advancing] = api.useAdvanceLabMutation();
  const [result, resulting] = api.useResultLabMutation();
  const [sign, signing] = api.useSignLabMutation();
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");
  const steps = [{ name: "Ordered", at: o.orderedAt }, { name: "Sample taken", at: o.collectedAt }, { name: "In the lab", at: o.inLabAt }, { name: "Result", at: o.resultedAt }, { name: "Signed", at: o.signedAt }];
  // Where the result lies between low and high. The usual range is the middle half of the bar.
  const spot = o.value === null ? 0 : Math.min(98, Math.max(2, 25 + ((o.value - o.low) / (o.high - o.low)) * 50));
  return (
    <Sheet open onOpenChange={(x) => !x && onClose()}>
      <SheetContent className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="p-5 pr-12"><SheetTitle className="wide text-xl font-semibold">{o.test}</SheetTitle><SheetDescription>{o.number}, {o.sample.toLowerCase()}{o.priority === "URGENT" ? ", urgent" : ""}</SheetDescription></SheetHeader>
        <div className="grid gap-5 px-5 pb-6">
          <Link href={`/app/patients/${o.patientId}?tab=labs`} className="ring-focus rounded-xl bg-muted p-3 text-sm hover:bg-well"><Person name={o.patient} sub={o.mrn} /></Link>
          {o.value !== null && (
            <div className="rounded-xl border p-4">
              <p className="flex items-baseline justify-between gap-3"><span><span className="numeral text-3xl">{o.value}</span> <span className="text-sm text-soft">{o.unit}</span></span>{o.flag === "normal" ? <Tag tone="good">Usual</Tag> : <Tag tone="bad">Too {o.flag}</Tag>}</p>
              <div aria-hidden className="relative mt-4 h-2 rounded-full bg-bad-soft"><span className="absolute inset-y-0 left-1/4 w-1/2 bg-brand/70" /><span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-sheet bg-ink" style={{ left: `${spot}%` }} /></div>
              <p className="figure mt-2 flex justify-between px-[calc(25%-0.75rem)] text-xs text-soft"><span>{o.low}</span><span>{o.high}</span></p>
            </div>
          )}
          <ol className="grid gap-3 text-sm">{steps.map((s) => <li key={s.name} className={cn("flex items-center gap-3", !s.at && "text-soft")}>{s.at ? <CircleCheck className="size-4.5 text-good" aria-hidden /> : <span aria-hidden className="size-4.5 rounded-full border-2" />}<span className="flex-1">{s.name}</span>{s.at && <span className="figure text-xs text-soft">{day(s.at)}, {clock(s.at)}</span>}</li>)}</ol>
          <dl><Row label="Ordered by">{o.orderedBy}</Row>{o.signedBy && <Row label="Signed by">{o.signedBy}</Row>}{o.comment && <Row label="Comment">{o.comment}</Row>}</dl>
          {edit && o.status === "ORDERED" && <Button size="lg" disabled={advancing.isLoading} onClick={() => act(advance(o.id), "Sample taken")}>The sample is taken</Button>}
          {edit && o.status === "COLLECTED" && <Button size="lg" disabled={advancing.isLoading} onClick={() => act(advance(o.id), "The lab has it")}>The lab has it</Button>}
          {edit && o.status === "IN_LAB" && (
            <form noValidate className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); const r = await result({ id: o.id, value: value.trim() ? Number(value.replace(",", ".")) : NaN }); if ("data" in r) toast.success("Result saved"); }}>
              <TextField label="Result" after={o.unit} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} hint={`Usual: ${o.low} to ${o.high}`} error={errorOf(resulting.error, "value") ?? otherError(resulting.error, ["value"])} />
              <Button type="submit" size="lg" disabled={resulting.isLoading}>Save the result</Button>
            </form>
          )}
          {edit && o.status === "RESULTED" && (
            <form noValidate className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await sign({ id: o.id, comment }))) { toast.success("Signed"); onClose(); } }}>
              <TextField label="Comment" hint="Optional" value={comment} onChange={(e) => setComment(e.target.value)} error={errorOf(signing.error, "comment") ?? otherError(signing.error, ["comment"])} />
              <Button type="submit" size="lg" disabled={signing.isLoading}><Signature />Sign the result</Button>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
