"use client";

import { Ban, Factory, FileText, HandCoins, Mail, PackageCheck, Pencil, Plus, ReceiptText, Send, ThumbsDown, ThumbsUp, Trash2, Truck, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Figure, Figures, Load, PageHead, Pager, Panel, Row, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { History } from "@/components/shared/history";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { centsOf, count, moneyText, plural, usd, usdShort } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { INVOICES, ORDERS, QUOTES, WORK } from "@/lib/names";
import { addDays, date, dayShort, shortDate, today } from "@/lib/time";
import type { Customer, Line, Order, Product, Quote } from "@/lib/types";
import { api } from "@/store/api";
import { Late, LinkRow } from "./production";

const SHOW = [["ACTIVE", "Open"], ["MAKING", "In production"], ["READY", "Ready to ship"], ["SHIPPED", "Shipped"], ["", "All"]] as const;
type Show = (typeof SHOW)[number][0];

export function Orders() {
  const { typed, setTyped, calm } = useSearchText();
  const [show, setShow] = useParam<Show>("status", "ACTIVE", SHOW.map(([v]) => v));
  const [page, setPage] = useState(0);
  const q = api.useOrdersQuery({ q: calm, status: show, page });
  const { data: home } = api.useHomeQuery();
  const s = home?.sales;
  return (
    <Section part="Sales">
      {s && (
        <Figures className="mb-4">
          <Figure icon={Wallet} label="Shipped in 30 days" value={usdShort(s.shippedMonth)}>{usdShort(s.shippedBefore)} in the 30 days before</Figure>
          <Figure icon={Factory} label="Still to ship" value={usdShort(s.backlog)}>{plural(s.openOrders, "open order")}</Figure>
          <Figure icon={PackageCheck} label="Ready to ship" value={count(s.readyOrders)}>{s.readyOrders ? "all parts are on the shelf" : "nothing waits at the door"}</Figure>
          <Figure icon={FileText} label="Open quotes" value={count(s.openQuotes)} href="/app/sales/quotes">wait for an answer</Figure>
        </Figures>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Choices label="Show" value={show} onChange={(v) => { setShow(v); setPage(0); }} options={SHOW.map(([value, label]) => ({ value, label }))} />
        <SearchField label="Number or customer" className="w-full sm:ml-auto sm:w-72" value={typed} onChange={(v) => { setTyped(v); setPage(0); }} />
      </div>
      <Load q={q} rows={2}>{({ orders, total }) => orders.length ? <><OrderList orders={orders} /><Pager page={page} pages={Math.ceil(total / 25)} onChange={setPage} /></> : <Empty title="No order here">A won quote becomes an order.</Empty>}</Load>
    </Section>
  );
}
const OrderList = ({ orders, customer = true }: { orders: Order[]; customer?: boolean }) => (
  <ListTable
    label="Orders" rows={orders} href={(o) => `/app/orders/${o.id}`} small={(o) => `${o.shippedAt ? `shipped ${shortDate(o.shippedAt)}` : `promised ${dayShort(o.promised)}`}, ${usdShort(o.total)}`}
    columns={[
      { name: "Order", cell: (o) => <><span className="block font-medium">{o.number}</span><span className="block truncate text-soft">{customer ? o.customer : o.lines.map((l) => l.name).join(", ")}</span></> },
      ...(customer ? [{ name: "Products", from: "lg" as const, cell: (o: Order) => <span className="line-clamp-1 max-w-80">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}</span> }] : []),
      { name: "Promised", from: "md", cell: (o) => <span className={cn(o.late && "font-medium text-bad-ink")}>{dayShort(o.promised)}{o.late && ", late"}</span> },
      { name: "Total", from: "md", right: true, cell: (o) => <span className="figure">{usd(o.total)}</span> },
      { name: "State", right: true, cell: (o) => <StateTag of={ORDERS} value={o.status} /> },
    ]}
  />
);

const STAGES = ["OPEN", "MAKING", "READY", "SHIPPED"];
export function OrderDetail({ id }: { id: string }) {
  const q = api.useOrderQuery(id);
  const can = useCan();
  const [move, { isLoading }] = api.useMoveOrderMutation();
  const [sure, setSure] = useState(false);
  const edit = can("sales", "edit");
  return (
    <>
      <BackLink href="/app/sales">Orders</BackLink>
      <Load q={q}>
        {(o) => {
          const at = STAGES.indexOf(o.status);
          const unplanned = o.lines.some((l) => !l.workOrderId);
          return (
            <>
              <PageHead title={<span className="flex flex-wrap items-center gap-3">{o.number}<StateTag of={ORDERS} value={o.status} />{o.late && <Late />}</span>} note={`${o.customer}, promised for ${date(`${o.promised}T12:00:00Z`)}`}>
                {edit && ["OPEN", "MAKING"].includes(o.status) && unplanned && <Button size="lg" disabled={isLoading} onClick={() => act(move({ id, action: "plan" }), "The work orders are planned")}><Factory />Plan production</Button>}
                {edit && o.status === "READY" && <Button size="lg" disabled={isLoading} onClick={() => act(move({ id, action: "ship" }), `${o.number} is on its way. The invoice is written.`)}><Truck />Ship and invoice</Button>}
                {edit && ["OPEN", "MAKING"].includes(o.status) && <Button size="lg" variant="ghost" onClick={() => setSure(true)}><Ban />Cancel</Button>}
              </PageHead>
              {at >= 0 && (
                <ol className="lift mb-3 grid grid-cols-4 gap-2 rounded-xl bg-sheet p-4 text-sm sm:mb-4 sm:rounded-2xl sm:p-5">
                  {STAGES.map((s, i) => <li key={s} aria-current={i === at ? "step" : undefined}><span aria-hidden className={cn("block h-1.5 rounded-full", i < at ? "bg-ink" : i === at ? "bg-lime-deep" : "bg-well")} /><span className={cn("mt-2 block", i === at ? "font-medium" : "text-soft")}>{ORDERS[s].name}</span></li>)}
                </ol>
              )}
              <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[1fr_22rem]">
                <Lines lines={o.lines} total={o.total} work />
                <div className="grid gap-3 sm:gap-4">
                  <Panel title="Summary"><dl><Row label="Customer"><LinkRow href={`/app/customers/${o.customerId}`}>{o.customer}</LinkRow></Row><Row label="Ordered">{shortDate(o.createdAt)}</Row>{o.quoteId && <Row label="Quote"><LinkRow href={`/app/quotes/${o.quoteId}`}>Open the quote</LinkRow></Row>}{o.shippedAt && <Row label="Shipped">{shortDate(o.shippedAt)}</Row>}{o.invoiceId && can("finance") && <Row label="Invoice"><LinkRow href={`/app/invoices/${o.invoiceId}`}>Open the invoice</LinkRow></Row>}</dl></Panel>
                  <Panel title="History"><History target={`orders/${o.id}`} /></Panel>
                </div>
              </div>
              <Confirm open={sure} onClose={() => setSure(false)} title={`Cancel ${o.number}?`} action="Cancel the order" busy={isLoading} onConfirm={async () => { await act(move({ id, action: "cancel" }), `${o.number} is cancelled`); setSure(false); }}>Work orders that have not begun are cancelled too, and their material becomes free.</Confirm>
            </>
          );
        }}
      </Load>
    </>
  );
}

export function Lines({ lines, total, work }: { lines: Line[]; total: number; work?: boolean }) {
  const can = useCan();
  return (
    <div className="lift min-w-0 rounded-xl bg-sheet p-4 sm:rounded-2xl sm:p-6">
      <h2 className="mb-2 font-semibold">Products</h2>
      <ul>
        {lines.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b py-3.5 text-sm">
            <span className="min-w-0 flex-1 basis-48"><span className="block font-medium">{l.name}</span><span className="text-xs text-soft">{l.sku}</span></span>
            {work && <span className="flex items-center gap-2">{l.workOrderId ? <>{can("production") ? <LinkRow href={`/app/work-orders/${l.workOrderId}`}>{l.workOrder}</LinkRow> : l.workOrder}{l.workStatus && <StateTag of={WORK} value={l.workStatus} />}</> : <Tag>Not planned yet</Tag>}</span>}
            <span className="figure text-soft">{count(l.qty)} × {usd(l.price)}</span>
            <span className="figure ml-auto w-24 text-right font-medium">{usd(l.qty * l.price)}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between pt-4"><span className="text-sm text-soft">Total</span><span className="numeral text-2xl">{usd(total)}</span></p>
    </div>
  );
}

const QSHOW = [["OPEN", "Open"], ["DRAFT", "Drafts"], ["SENT", "Sent"], ["WON", "Won"], ["LOST", "Lost"], ["", "All"]] as const;
export function Quotes() {
  const can = useCan();
  const [show, setShow] = useParam<(typeof QSHOW)[number][0]>("status", "OPEN", QSHOW.map(([v]) => v));
  const q = api.useQuotesQuery(show);
  const [adding, setAdding] = useState(false);
  return (
    <Section part="Sales" action={can("sales", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New quote</Button>}>
      <Choices label="Show" value={show} onChange={setShow} className="mb-4" options={QSHOW.map(([value, label]) => ({ value, label }))} />
      <Load q={q} rows={2}>
        {({ quotes }) => quotes.length ? <QuoteList quotes={quotes} /> : <Empty title="No quote here" action={can("sales", "edit") && <Button onClick={() => setAdding(true)}><Plus />New quote</Button>}>Write one, send it, and turn it into an order when the customer says yes.</Empty>}
      </Load>
      {adding && <QuoteForm onClose={() => setAdding(false)} />}
    </Section>
  );
}
const QuoteList = ({ quotes }: { quotes: Quote[] }) => (
  <ListTable
    label="Quotes" rows={quotes} href={(x) => `/app/quotes/${x.id}`} small={(x) => `valid until ${dayShort(x.validUntil)}, ${usdShort(x.total)}`}
    columns={[
      { name: "Quote", cell: (x) => <><span className="block font-medium">{x.number}</span><span className="block truncate text-soft">{x.customer}</span></> },
      { name: "Products", from: "lg", cell: (x) => <span className="line-clamp-1 max-w-80">{x.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}</span> },
      { name: "Wanted for", from: "md", cell: (x) => dayShort(x.wanted) },
      { name: "Valid until", from: "md", cell: (x) => dayShort(x.validUntil) },
      { name: "Total", from: "md", right: true, cell: (x) => <span className="figure">{usd(x.total)}</span> },
      { name: "State", right: true, cell: (x) => <StateTag of={QUOTES} value={x.status} /> },
    ]}
  />
);

export function QuotePage({ id }: { id: string }) {
  const q = api.useQuoteQuery(id);
  const can = useCan();
  const router = useRouter();
  const [move, { isLoading }] = api.useMoveQuoteMutation();
  const [editing, setEditing] = useState(false);
  const edit = can("sales", "edit");
  const win = async () => {
    const won = await move({ id, action: "WIN" });
    if ("data" in won && won.data?.orderId) {
      toast.success("Won. The order is written.");
      router.push(`/app/orders/${won.data.orderId}`);
    } else if ("error" in won) await act({ unwrap: () => Promise.reject(won.error) });
  };
  return (
    <>
      <BackLink href="/app/sales/quotes">Quotes</BackLink>
      <Load q={q}>
        {(x) => (
          <>
            <PageHead title={<span className="flex flex-wrap items-center gap-3">{x.number}<StateTag of={QUOTES} value={x.status} /></span>} note={`${x.customer}, valid until ${date(`${x.validUntil}T12:00:00Z`)}`}>
              {edit && x.status === "DRAFT" && <><Button size="lg" disabled={isLoading} onClick={() => act(move({ id, action: "SEND" }), `${x.number} is marked as sent`)}><Send />Mark as sent</Button><Button size="lg" variant="outline" onClick={() => setEditing(true)}><Pencil />Change</Button></>}
              {edit && x.status === "SENT" && <><Button size="lg" disabled={isLoading} onClick={win}><ThumbsUp />Won, make the order</Button><Button size="lg" variant="outline" disabled={isLoading} onClick={() => act(move({ id, action: "LOSE" }), `${x.number} is lost`)}><ThumbsDown />Lost</Button></>}
            </PageHead>
            <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[1fr_22rem]">
              <Lines lines={x.lines} total={x.total} />
              <div className="grid gap-3 sm:gap-4">
                <Panel title="Summary"><dl><Row label="Customer"><LinkRow href={`/app/customers/${x.customerId}`}>{x.customer}</LinkRow></Row><Row label="Written">{shortDate(x.createdAt)}</Row><Row label="Wanted for">{dayShort(x.wanted)}</Row><Row label="Valid until">{dayShort(x.validUntil)}</Row>{x.orderId && <Row label="Order"><LinkRow href={`/app/orders/${x.orderId}`}>Open the order</LinkRow></Row>}</dl>{x.note && <p className="mt-3 rounded-lg bg-muted p-3 text-sm">{x.note}</p>}</Panel>
                <Panel title="History"><History target={`quotes/${x.id}`} /></Panel>
              </div>
            </div>
            {editing && <QuoteForm quote={x} onClose={() => setEditing(false)} />}
          </>
        )}
      </Load>
    </>
  );
}

function QuoteForm({ quote, customerId = "", onClose }: { quote?: Quote; customerId?: string; onClose: () => void }) {
  const router = useRouter();
  const { data: customers } = api.useCustomersQuery();
  const { data: products } = api.useProductsQuery();
  const [save, { isLoading, error }] = api.useSaveQuoteMutation();
  const { values, set, text } = useForm({ customerId: quote?.customerId ?? customerId, validUntil: quote?.validUntil ?? addDays(today(), 14), wanted: quote?.wanted ?? addDays(today(), 28), note: quote?.note ?? "" });
  const [lines, setLines] = useState<{ sku: string; qty: string; price: string }[]>(quote?.lines.map((l) => ({ sku: l.sku, qty: String(l.qty), price: moneyText(l.price) })) ?? []);
  const [wrong, setWrong] = useState("");
  const change = (i: number, part: Partial<(typeof lines)[number]>) => setLines((all) => all.map((l, j) => (i === j ? { ...l, ...part } : l)));
  const total = lines.reduce((n, l) => n + (Number(l.qty) || 0) * (centsOf(l.price) ?? 0), 0);
  const left = products?.products.filter((p) => !lines.some((l) => l.sku === p.sku)) ?? [];
  return (
    <FormDialog open wide onClose={onClose} title={quote ? `Change ${quote.number}` : "New quote"} submit="Save the draft" busy={isLoading} error={wrong || otherError(error, ["customerId", "validUntil", "wanted", "note"])}
      onSubmit={async () => {
        const ready = lines.map((l) => ({ sku: l.sku, qty: Number(l.qty), price: centsOf(l.price) ?? -1 }));
        const bad = ready.some((l) => l.price < 0);
        setWrong(bad ? "Enter every price as an amount, such as 87.00." : "");
        if (bad) return;
        const saved = await save({ id: quote?.id ?? "", ...values, lines: ready });
        if (!("data" in saved) || !saved.data) return;
        toast.success(`${saved.data.number} is saved`);
        onClose();
        if (!quote) router.push(`/app/quotes/${saved.data.id}`);
      }}>
      <PickField label="Customer" value={values.customerId} onChange={(v) => set("customerId", v)} error={errorOf(error, "customerId")} options={(customers?.customers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Valid until" type="date" error={errorOf(error, "validUntil")} {...text("validUntil")} /><TextField label="Wanted for" type="date" error={errorOf(error, "wanted")} {...text("wanted")} /></div>
      <div className="grid gap-3">
        {lines.map((l, i) => {
          const p = products?.products.find((x) => x.sku === l.sku);
          return (
            <div key={l.sku} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 rounded-xl bg-muted p-3 sm:grid-cols-[1fr_6rem_8rem_auto]">
              <p className="min-w-0 self-center text-sm max-sm:col-span-3"><span className="block truncate font-medium">{p?.name ?? l.sku}</span><span className="text-xs text-soft">{p && `list price ${usd(p.price)}`}</span></p>
              <TextField label="Pieces" inputMode="numeric" value={l.qty} onChange={(e) => change(i, { qty: e.target.value })} />
              <TextField label="Price each" before="$" inputMode="decimal" value={l.price} onChange={(e) => change(i, { price: e.target.value })} />
              <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove ${p?.name}`} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          );
        })}
        {left.length > 0 && <PickField label={lines.length ? "Add another product" : "Add a product"} value="" onChange={(v) => { const p = left.find((x) => x.sku === v); if (p) setLines([...lines, { sku: p.sku, qty: "10", price: moneyText(p.price) }]); }} options={left.map((p) => ({ value: p.sku, label: `${p.name}, ${usd(p.price)}` }))} />}
        <div className="flex items-baseline justify-between border-t pt-3"><span className="text-sm text-soft">Total</span><span className="numeral text-xl">{usd(total)}</span></div>
      </div>
      <AreaField label="Note" error={errorOf(error, "note")} {...text("note")} />
    </FormDialog>
  );
}

export function Customers() {
  const q = api.useCustomersQuery();
  const can = useCan();
  const [adding, setAdding] = useState(false);
  return (
    <Section part="Sales" action={can("sales", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New customer</Button>}>
      <Load q={q} rows={1}>
        {({ customers }) => customers.length ? (
          <ListTable
            label="Customers" rows={customers} href={(c) => `/app/customers/${c.id}`} small={(c) => `${c.city}, ${plural(c.openOrders, "open order")}`}
            columns={[
              { name: "Customer", cell: (c) => <><span className="block font-medium">{c.name}</span><span className="block text-xs text-soft max-md:hidden">{c.city}</span></> },
              { name: "Contact", from: "lg", cell: (c) => c.contact },
              { name: "Open orders", from: "md", right: true, cell: (c) => <span className="figure">{count(c.openOrders)}</span> },
              { name: "Owes", from: "md", right: true, cell: (c) => <span className="figure">{c.owed ? usdShort(c.owed) : "–"}</span> },
              { name: "Bought in a year", right: true, cell: (c) => <span className="figure font-medium">{usdShort(c.revenue)}</span> },
            ]}
          />
        ) : <Empty title="No customers yet">Add the first one to write a quote.</Empty>}
      </Load>
      {adding && <CustomerForm onClose={() => setAdding(false)} />}
    </Section>
  );
}
function CustomerForm({ c, onClose }: { c?: Customer; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSaveCustomerMutation();
  const { values, text } = useForm({ name: c?.name ?? "", contact: c?.contact ?? "", email: c?.email ?? "", city: c?.city ?? "", terms: String(c?.terms ?? 30) });
  return (
    <FormDialog open onClose={onClose} title={c ? "Change the customer" : "New customer"} submit="Save" busy={isLoading} error={otherError(error, ["name", "contact", "email", "city", "terms"])} onSubmit={async () => { if ("data" in (await save({ id: c?.id ?? "", ...values, terms: Number(values.terms) }))) onClose(); }}>
      <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Contact" error={errorOf(error, "contact")} {...text("contact")} /><TextField label="City" error={errorOf(error, "city")} {...text("city")} /></div>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} /><TextField label="Pays within" inputMode="numeric" after="days" error={errorOf(error, "terms")} {...text("terms")} /></div>
    </FormDialog>
  );
}

export function CustomerPage({ id }: { id: string }) {
  const q = api.useCustomerQuery(id);
  const can = useCan();
  const [dialog, setDialog] = useState<"edit" | "quote" | null>(null);
  return (
    <>
      <BackLink href="/app/sales/customers">Customers</BackLink>
      <Load q={q}>
        {({ customer: c, orders, quotes, invoices }) => (
          <>
            <PageHead title={c.name} note={`${c.city}${c.contact ? `, ${c.contact}` : ""}`}>
              {can("sales", "edit") && <><Button size="lg" onClick={() => setDialog("quote")}><Plus />New quote</Button><Button size="lg" variant="ghost" onClick={() => setDialog("edit")}><Pencil />Change</Button></>}
            </PageHead>
            <Figures>
              <Figure icon={HandCoins} label="Bought in a year" value={usdShort(c.revenue)} />
              <Figure icon={PackageCheck} label="Open orders" value={count(c.openOrders)} />
              <Figure icon={ReceiptText} label="Owes" value={c.owed ? usdShort(c.owed) : "Nothing"}>pays within {plural(c.terms, "day")}</Figure>
              <Figure icon={Mail} label="Email" value={c.email ? <a href={`mailto:${c.email}`} className="ring-focus block truncate rounded-sm text-base underline decoration-quiet underline-offset-4">{c.email}</a> : "–"} />
            </Figures>
            <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
              <div className="grid min-w-0 gap-3"><h2 className="font-semibold">Orders</h2>{orders.length ? <OrderList orders={orders} customer={false} /> : <Empty title="No orders yet" />}</div>
              <div className="grid min-w-0 gap-3 sm:gap-4">
                <Panel title="Quotes"><ul className="text-sm">{quotes.slice(0, 6).map((x) => <li key={x.id} className="flex items-center justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span><LinkRow href={`/app/quotes/${x.id}`}>{x.number}</LinkRow><span className="figure block text-xs text-soft">{usd(x.total)}</span></span><StateTag of={QUOTES} value={x.status} /></li>)}</ul>{!quotes.length && <p className="text-sm text-soft">No quotes yet.</p>}</Panel>
                {can("finance") && <Panel title="Invoices"><ul className="text-sm">{invoices.slice(0, 6).map((x) => <li key={x.id} className="flex items-center justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span><LinkRow href={`/app/invoices/${x.id}`}>{x.number}</LinkRow><span className="figure block text-xs text-soft">{usd(x.amount)}, due {dayShort(x.due)}</span></span><StateTag of={INVOICES} value={x.status} /></li>)}</ul>{!invoices.length && <p className="text-sm text-soft">No invoices yet.</p>}</Panel>}
              </div>
            </div>
            {dialog === "edit" && <CustomerForm c={c} onClose={() => setDialog(null)} />}
            {dialog === "quote" && <QuoteForm customerId={c.id} onClose={() => setDialog(null)} />}
          </>
        )}
      </Load>
    </>
  );
}

export function Prices() {
  const q = api.useProductsQuery();
  const can = useCan();
  const [open, setOpen] = useState<Product | null>(null);
  return (
    <Section part="Sales" note="The list prices that new quotes start with. A quote or an order keeps the price it was written with.">
      <Load q={q} rows={1}>
        {({ products }) => <ListTable label="Prices" rows={products.map((p) => ({ ...p, id: p.sku }))} columns={[{ name: "Product", cell: (p) => <><span className="block font-medium">{p.name}</span><span className="text-xs text-soft">{p.sku}</span></> }, { name: "Price each", right: true, cell: (p) => <span className="flex items-center justify-end gap-3"><span className="figure text-base font-semibold">{usd(p.price)}</span>{can("sales", "edit") && <Button variant="ghost" size="icon" aria-label={`Change the price of ${p.name}`} onClick={() => setOpen(p)}><Pencil /></Button>}</span> }]} />}
      </Load>
      {open && <PriceForm p={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}
function PriceForm({ p, onClose }: { p: Product; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSetPriceMutation();
  const [wrong, setWrong] = useState("");
  const { values, text } = useForm({ price: moneyText(p.price) });
  return (
    <FormDialog open onClose={onClose} title={`Price of ${p.name}`} note="Quotes and orders that exist keep their price." submit="Save" busy={isLoading} error={otherError(error, ["price"])}
      onSubmit={async () => {
        const price = centsOf(values.price);
        setWrong(price === null ? "Enter an amount, such as 87.00." : "");
        if (price !== null && "data" in (await save({ sku: p.sku, price }))) onClose();
      }}>
      <TextField label="Price each" before="$" inputMode="decimal" error={wrong || errorOf(error, "price")} {...text("price")} />
    </FormDialog>
  );
}
