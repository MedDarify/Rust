"use client";

import { CalendarClock, HandCoins, ReceiptText, Scale, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Figure, Figures, Load, PageHead, Panel, Row, StateTag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { History } from "@/components/shared/history";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { centsOf, count, moneyText, plural, share, usd, usdShort } from "@/lib/format";
import { useCan, useNow, useParam } from "@/lib/hooks";
import { INVOICES, METHODS, picks, WORK } from "@/lib/names";
import { clock, DAY, dayShort, shortDate, today } from "@/lib/time";
import type { Invoice, JobCost } from "@/lib/types";
import { api } from "@/store/api";
import { LinkRow } from "./production";
import { Lines } from "./sales";

const SHOW = [["OPEN", "Not paid"], ["OVERDUE", "Overdue"], ["PAID", "Paid"], ["", "All"]] as const;
const daysLate = (due: string) => Math.round((Date.parse(today()) - Date.parse(due)) / DAY);

export function Invoices() {
  const [show, setShow] = useParam<(typeof SHOW)[number][0]>("status", "OPEN", SHOW.map(([v]) => v));
  const q = api.useInvoicesQuery(show);
  const now = useNow();
  return (
    <Section part="Finance">
      <Load q={q} rows={2}>
        {({ invoices, open, overdue }) => (
          <>
            <Figures className="mb-4 xl:grid-cols-3">
              <Figure icon={HandCoins} label="Customers owe" value={usdShort(open)}>all invoices that are not paid</Figure>
              <Figure icon={CalendarClock} label="Overdue" value={usdShort(overdue)}>{open ? `${share(overdue / open)} of what they owe` : "nothing is open"}</Figure>
              <Figure icon={ReceiptText} label="In this list" value={count(invoices.length)}>{plural(new Set(invoices.map((i) => i.customerId)).size, "customer")}</Figure>
            </Figures>
            <Choices label="Show" value={show} onChange={setShow} className="mb-4" options={SHOW.map(([value, label]) => ({ value, label }))} />
            {invoices.length ? (
              <ListTable
                label="Invoices" rows={invoices} href={(i) => `/app/invoices/${i.id}`} small={(i) => `due ${dayShort(i.due)}, ${usdShort(i.amount - i.paid)} open`}
                columns={[
                  { name: "Invoice", cell: (i) => <><span className="block font-medium">{i.number}</span><span className="block truncate text-soft">{i.customer}</span></> },
                  { name: "Written", from: "lg", cell: (i) => shortDate(i.issued) },
                  { name: "Due", from: "md", cell: (i) => <span className={cn(i.status === "OVERDUE" && "font-medium text-bad-ink")}>{dayShort(i.due)}{now > 0 && i.status === "OVERDUE" && <span className="block text-xs font-normal">{plural(daysLate(i.due), "day")} late</span>}</span> },
                  { name: "Amount", from: "md", right: true, cell: (i) => <span className="figure">{usd(i.amount)}</span> },
                  { name: "Open", from: "lg", right: true, cell: (i) => <span className="figure font-medium">{i.amount === i.paid ? "–" : usd(i.amount - i.paid)}</span> },
                  { name: "State", right: true, cell: (i) => <StateTag of={INVOICES} value={i.status} /> },
                ]}
              />
            ) : <Empty title="No invoice here">An invoice is written when an order ships.</Empty>}
          </>
        )}
      </Load>
    </Section>
  );
}

export function InvoicePage({ id }: { id: string }) {
  const q = api.useInvoiceQuery(id);
  const can = useCan();
  const [paying, setPaying] = useState(false);
  return (
    <>
      <BackLink href="/app/finance">Invoices</BackLink>
      <Load q={q}>
        {(i) => (
          <>
            <PageHead title={<span className="flex flex-wrap items-center gap-3">{i.number}<StateTag of={INVOICES} value={i.status} /></span>} note={`${i.customer}, due ${dayShort(i.due)}`}>
              {can("finance", "edit") && i.paid < i.amount && <Button size="lg" onClick={() => setPaying(true)}><HandCoins />Record a payment</Button>}
            </PageHead>
            <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[1fr_22rem]">
              <div className="grid min-w-0 gap-3 sm:gap-4">
                <Panel title={i.paid >= i.amount ? "Paid in full" : `${usd(i.amount - i.paid)} is open`} note={`${usd(i.paid)} of ${usd(i.amount)} is paid`}><Progress value={i.paid / (i.amount || 1)} className="h-3" /></Panel>
                <Lines lines={i.lines} total={i.amount} />
              </div>
              <div className="grid min-w-0 gap-3 sm:gap-4">
                <Panel title="Summary"><dl><Row label="Customer">{can("sales") ? <LinkRow href={`/app/customers/${i.customerId}`}>{i.customer}</LinkRow> : i.customer}</Row><Row label="Order">{can("sales") ? <LinkRow href={`/app/orders/${i.orderId}`}>{i.order}</LinkRow> : i.order}</Row><Row label="Written">{shortDate(i.issued)}</Row><Row label="Due">{dayShort(i.due)}</Row></dl></Panel>
                <Panel title="Payments">{i.payments.length ? <ul className="text-sm">{i.payments.map((p) => <li key={p.id} className="flex justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span>{METHODS[p.method]}<span className="block text-xs text-soft">{shortDate(p.at)}, {p.actor}</span></span><span className="figure font-medium">{usd(p.amount)}</span></li>)}</ul> : <p className="text-sm text-soft">Nothing is paid yet.</p>}</Panel>
                <Panel title="History"><History target={`invoices/${i.id}`} /></Panel>
              </div>
            </div>
            {paying && <PayForm i={i} onClose={() => setPaying(false)} />}
          </>
        )}
      </Load>
    </>
  );
}
function PayForm({ i, onClose }: { i: Invoice; onClose: () => void }) {
  const [pay, { isLoading, error }] = api.usePayMutation();
  // Made once per form, so pressing twice pays once.
  const [key] = useState(() => crypto.randomUUID());
  const [wrong, setWrong] = useState("");
  const { values, set, text } = useForm({ amount: moneyText(i.amount - i.paid), method: "TRANSFER" });
  return (
    <FormDialog open onClose={onClose} title="Record a payment" note={`${i.number}, ${i.customer}. ${usd(i.amount - i.paid)} is open.`} submit="Record it" busy={isLoading} error={otherError(error, ["amount", "method"])}
      onSubmit={async () => {
        const amount = centsOf(values.amount);
        setWrong(amount === null ? "Enter an amount, such as 1250.00." : "");
        if (amount !== null && "data" in (await pay({ id: i.id, amount, method: values.method, key }))) onClose();
      }}>
      <TextField label="Amount" before="$" inputMode="decimal" autoFocus error={wrong || errorOf(error, "amount")} {...text("amount")} />
      <PickField label="How" value={values.method} onChange={(v) => set("method", v)} options={picks(METHODS)} error={errorOf(error, "method")} />
    </FormDialog>
  );
}

export function Payments() {
  const q = api.usePaymentsQuery();
  return (
    <Section part="Finance">
      <Load q={q} rows={1}>
        {({ payments }) => payments.length ? (
          <ListTable
            label="Payments" rows={payments} href={(p) => `/app/invoices/${p.invoiceId}`} small={(p) => `${METHODS[p.method]}, ${shortDate(p.at)}`}
            columns={[
              { name: "From", cell: (p) => <><span className="block font-medium">{p.customer}</span><span className="block text-soft">{p.invoice}</span></> },
              { name: "How", from: "md", cell: (p) => METHODS[p.method] },
              { name: "When", from: "md", cell: (p) => `${shortDate(p.at)}, ${clock(p.at)}` },
              { name: "Recorded by", from: "lg", cell: (p) => p.actor },
              { name: "Amount", right: true, cell: (p) => <span className="figure font-medium">{usd(p.amount)}</span> },
            ]}
          />
        ) : <Empty title="No payments yet">Record one on the page of an invoice.</Empty>}
      </Load>
    </Section>
  );
}

const marginOf = (j: JobCost) => (j.price ? (j.price - j.actual.total) / j.price : null);
export function JobCosts() {
  const [days, setDays] = useParam<"30" | "90" | "365">("days", "30", ["30", "90", "365"]);
  const [show, setShow] = useParam<"DONE" | "" | "OVER">("status", "DONE", ["DONE", "", "OVER"]);
  const q = api.useJobCostsQuery(Number(days));
  return (
    <Section part="Finance" note="What each job cost: material from the shelf, the time of people and machines, and overhead." action={<Choices label="Time" value={days} onChange={setDays} options={[{ value: "30", label: "30 days" }, { value: "90", label: "90 days" }, { value: "365", label: "A year" }]} />}>
      <Load q={q} rows={2}>
        {({ jobs }) => {
          const done = jobs.filter((j) => j.status === "DONE");
          const sum = (f: (j: JobCost) => number) => done.reduce((n, j) => n + f(j), 0);
          const [cost, plan] = [sum((j) => j.actual.total), sum((j) => j.estimate.total)];
          const sold = done.filter((j) => j.price);
          const income = sold.reduce((n, j) => n + (j.price ?? 0), 0);
          const spent = sold.reduce((n, j) => n + j.actual.total, 0);
          const over = done.filter((j) => j.actual.total > j.estimate.total * 1.1);
          const rows = (show === "OVER" ? over : show === "DONE" ? done : jobs).map((j) => ({ ...j, id: j.workOrderId }));
          return (
            <>
              <Figures className="mb-4">
                <Figure icon={Scale} label="Finished jobs cost" value={usdShort(cost)}>{usdShort(plan)} was the estimate</Figure>
                <Figure icon={cost > plan ? TrendingUp : TrendingDown} label="Against the estimate" value={plan ? `${cost > plan ? "+" : "−"}${share(Math.abs(cost - plan) / plan, 1)}` : "–"}>{plural(done.length, "finished job")}</Figure>
                <Figure icon={HandCoins} label="Margin" value={income ? share((income - spent) / income, 1) : "–"}>on jobs made for an order</Figure>
                <Figure icon={CalendarClock} label="Far over" value={count(over.length)}>cost 10% more than estimated</Figure>
              </Figures>
              <Choices label="Show" value={show} onChange={setShow} className="mb-4" options={[{ value: "DONE", label: "Finished", count: done.length }, { value: "OVER", label: "Far over", count: over.length }, { value: "", label: "With running ones", count: jobs.length }]} />
              {rows.length ? (
                <ListTable
                  label="Job costs" rows={rows.slice(0, 100)} href={(j) => `/app/work-orders/${j.workOrderId}`} small={(j) => `${usdShort(j.actual.total)} of ${usdShort(j.estimate.total)}`}
                  columns={[
                    { name: "Job", cell: (j) => <><span className="block font-medium">{j.number}</span><span className="block truncate text-soft">{plural(j.qty, "piece")} of {j.itemName}</span></> },
                    { name: "Customer", from: "xl", cell: (j) => j.customer || "For stock" },
                    { name: "State", from: "lg", cell: (j) => <StateTag of={WORK} value={j.status} /> },
                    { name: "Estimate", from: "md", right: true, cell: (j) => <span className="figure text-soft">{usd(Math.round(j.estimate.total / 100) * 100)}</span> },
                    { name: "Real", from: "md", right: true, cell: (j) => <span className="figure font-medium">{usd(Math.round(j.actual.total / 100) * 100)}</span> },
                    { name: "Difference", from: "lg", right: true, cell: (j) => { const d = j.actual.total / (j.estimate.total || 1) - 1; return j.status === "DONE" ? <span className={cn("figure", d > 0.1 ? "font-medium text-bad-ink" : d < 0 && "text-good")}>{d > 0 ? "+" : "−"}{share(Math.abs(d))}</span> : <span className="text-soft">not done</span>; } },
                    { name: "Margin", right: true, cell: (j) => { const m = marginOf(j); return m === null || j.status !== "DONE" ? <span className="text-soft">–</span> : <span className={cn("figure font-medium", m < 0.1 && "text-bad-ink")}>{m < 0 ? "−" : ""}{share(Math.abs(m))}</span>; } },
                  ]}
                />
              ) : <Empty title="No job here">Pick a longer time.</Empty>}
              {rows.length > 100 && <p className="mt-3 text-sm text-soft">The newest 100 of {count(rows.length)} are shown.</p>}
            </>
          );
        }}
      </Load>
    </Section>
  );
}
