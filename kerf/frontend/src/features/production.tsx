"use client";

import { ArrowRight, Clock3, Factory, ListChecks, Plus, Siren } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Figure, Figures, Load, Pager, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { count, plural } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { KINDS, picks, PRIORITIES, WORK } from "@/lib/names";
import { addDays, dayShort, today } from "@/lib/time";
import type { WorkOrder } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";

const SHOW = [["OPEN", "Open"], ["LATE", "Late"], ["RUNNING", "Running"], ["PLANNED", "Planned"], ["RELEASED", "Released"], ["HOLD", "On hold"], ["DONE", "Done"], ["", "All"]] as const;
type Show = (typeof SHOW)[number][0];

/** How far a work order is: finished steps, plus the part of the running one that is made. */
const doneOf = (w: WorkOrder) => (w.status === "DONE" ? 1 : w.steps ? w.stepsDone / w.steps : 0);

export function WorkOrders() {
  const can = useCan();
  const [show, setShow] = useParam<Show>("status", "OPEN", SHOW.map(([v]) => v));
  const { typed, setTyped, calm } = useSearchText();
  const [page, setPage] = useState(0);
  const list = api.useWorkOrdersQuery({ q: calm, status: show, page }, POLL);
  const home = api.useHomeQuery();
  const [adding, setAdding] = useState(false);
  const p = home.data?.production;
  const pick = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };
  return (
    <Section part="Production" action={can("production", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New work order</Button>}>
      {p && (
        <Figures className="mb-4">
          <Figure icon={ListChecks} label="Open work orders" value={count(p.openOrders)}>{p.running === 1 ? "1 machine works on them" : `${p.running} machines work on them`}</Figure>
          <Figure icon={Clock3} label="Late" value={count(p.lateOrders)}>{p.lateOrders ? "past their day or planned past it" : "every order is on time"}</Figure>
          <Figure icon={Factory} label="Parts today" value={count(p.partsToday)}>good parts, all machines</Figure>
          <Figure icon={Siren} label="Machines stopped" value={`${p.down} of ${p.centers}`} href={can("floor") ? "/app/production/floor" : undefined}>{p.down ? "see the shop floor" : "all can work"}</Figure>
        </Figures>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Choices label="Show" value={show} onChange={pick(setShow)} options={SHOW.map(([value, label]) => ({ value, label }))} />
        <SearchField label="Number, product or customer" className="w-full sm:w-72" value={typed} onChange={(v) => { setTyped(v); setPage(0); }} />
      </div>
      <Load q={list} rows={2}>
        {({ orders, total }) => orders.length ? (
          <>
            <div className={cn("transition-opacity", !list.currentData && "opacity-60")}>
              <ListTable
                label="Work orders"
                rows={orders}
                href={(w) => `/app/work-orders/${w.id}`}
                small={(w) => <span className="flex items-center gap-2"><span className={cn(w.late && "font-medium text-bad-ink")}>due {dayShort(w.due)}</span><Progress value={doneOf(w)} className="w-20" /></span>}
                columns={[
                  { name: "Work order", cell: (w) => <><span className="block font-medium">{w.number}</span><span className="block truncate text-soft">{plural(w.qty, "piece")} of {w.itemName}</span></> },
                  { name: "Customer", from: "lg", cell: (w) => w.customer || "For stock" },
                  { name: "Now at", from: "xl", cell: (w) => (w.atOperation ? <><span className="block">{w.atOperation}</span><span className="block text-xs text-soft">{w.atCenter}</span></> : <span className="text-soft">–</span>) },
                  { name: "Steps", from: "md", cell: (w) => <span className="flex items-center gap-2"><Progress value={doneOf(w)} className="w-16" /><span className="figure text-xs text-soft">{w.stepsDone} of {w.steps}</span></span> },
                  { name: "Due", from: "md", cell: (w) => <span className={cn("figure", w.late && "font-medium text-bad-ink")}>{dayShort(w.due)}{w.late && <span className="block text-xs font-normal">late</span>}</span> },
                  { name: "Priority", from: "lg", cell: (w) => (w.priority === "NORMAL" ? <span className="text-soft">Normal</span> : <StateTag of={PRIORITIES} value={w.priority} />) },
                  { name: "State", right: true, cell: (w) => <StateTag of={WORK} value={w.status} /> },
                ]}
              />
            </div>
            <Pager page={page} pages={Math.ceil(total / 25)} onChange={setPage} />
          </>
        ) : <Empty title={calm ? "No work order matches" : "Nothing here"} action={can("production", "edit") && !calm && <Button onClick={() => setAdding(true)}><Plus />New work order</Button>}>{calm ? "Try a number such as WO-24650, a product or a customer." : "Work orders come from customer orders, or you plan one for the shelf."}</Empty>}
      </Load>
      {adding && <NewWorkOrder onClose={() => setAdding(false)} />}
    </Section>
  );
}
function NewWorkOrder({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { data } = api.useRoutingsQuery();
  const [add, { isLoading, error }] = api.useAddWorkOrderMutation();
  const { values, set, text } = useForm({ sku: "", qty: "50", due: addDays(today(), 14), priority: "NORMAL", customer: "" });
  const routing = data?.routings.find((r) => r.sku === values.sku);
  const qty = Number(values.qty) || 0;
  const hours = routing ? routing.steps.reduce((n, s) => n + s.setupMinutes + s.runMinutes * qty, 0) / 60 : 0;
  return (
    <FormDialog
      open wide onClose={onClose} title="New work order" note="It is planned on the machines right away. Nothing is taken from the shelves until you release it." submit="Plan it" busy={isLoading}
      error={otherError(error, ["sku", "qty", "due", "priority", "customer"])}
      onSubmit={async () => {
        const made = await add({ ...values, qty: Number(values.qty) });
        if (!("data" in made) || !made.data) return;
        toast.success(`${made.data.number} is planned`);
        router.push(`/app/work-orders/${made.data.id}`);
      }}
    >
      <PickField label="Product" value={values.sku} onChange={(v) => set("sku", v)} error={errorOf(error, "sku")} options={(data?.routings ?? []).map((r) => ({ value: r.sku, label: `${r.name} (${r.sku})` }))} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Quantity" inputMode="numeric" error={errorOf(error, "qty")} {...text("qty")} />
        <TextField label="Due" type="date" error={errorOf(error, "due")} {...text("due")} />
        <PickField label="Priority" value={values.priority} onChange={(v) => set("priority", v)} options={picks(PRIORITIES)} error={errorOf(error, "priority")} />
      </div>
      <TextField label="For whom" hint="Leave it empty when it goes on the shelf." error={errorOf(error, "customer")} {...text("customer")} />
      {routing && (
        <div className="rounded-xl bg-muted p-4 text-sm">
          <p className="font-medium">{plural(routing.steps.length, "step")}, about {plural(Math.round(hours), "machine hour")}</p>
          <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-soft">{routing.steps.map((s, i) => <li key={s.seq} className="flex items-center gap-2">{i > 0 && <ArrowRight className="size-3.5" aria-hidden />}<span>{s.name} <span className="text-xs">({KINDS[s.kind]?.toLowerCase()})</span></span></li>)}</ol>
        </div>
      )}
    </FormDialog>
  );
}

export function LinkRow({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="ring-focus rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{children}</Link>;
}
export const Late = () => <Tag tone="bad">Late</Tag>;
