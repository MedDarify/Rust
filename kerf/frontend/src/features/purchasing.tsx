"use client";

import { Ban, Clock3, Mail, PackageCheck, Pencil, Plus, Send, ShoppingCart, Trash2, Truck, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Figure, Figures, Load, PageHead, Panel, Row, SearchField, StateTag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { History } from "@/components/shared/history";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { amount, count, plural, share, usd, usdShort } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { PURCHASES } from "@/lib/names";
import { date, dayShort, shortDate } from "@/lib/time";
import type { Item, PurchaseOrder, Supplier } from "@/lib/types";
import { api } from "@/store/api";
import { Late, LinkRow } from "./production";

const SHOW = [["OPEN", "Open"], ["DRAFT", "Drafts"], ["SENT", "Sent"], ["PARTIAL", "Partly here"], ["RECEIVED", "Received"], ["", "All"]] as const;
type Show = (typeof SHOW)[number][0];

export function Purchases() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [show, setShow] = useParam<Show>("status", "OPEN", SHOW.map(([v]) => v));
  const q = api.usePurchasesQuery({ q: calm, status: show });
  const [adding, setAdding] = useState(false);
  return (
    <Section part="Purchasing" action={can("purchasing", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New purchase order</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Choices label="Show" value={show} onChange={setShow} options={SHOW.map(([value, label]) => ({ value, label }))} />
        <SearchField label="Number, supplier or item" className="w-full sm:ml-auto sm:w-72" value={typed} onChange={setTyped} />
      </div>
      <Load q={q} rows={2}>{({ orders }) => orders.length ? <PurchaseList orders={orders} /> : <Empty title={show === "OPEN" && !calm ? "Nothing is on the way" : "No purchase order matches"}>The buyer agent suggests an order when a shelf runs low.</Empty>}</Load>
      {adding && <NewPurchase onClose={() => setAdding(false)} />}
    </Section>
  );
}
const PurchaseList = ({ orders, supplier = true }: { orders: PurchaseOrder[]; supplier?: boolean }) => (
  <ListTable
    label="Purchase orders" rows={orders} href={(o) => `/app/purchase-orders/${o.id}`} small={(o) => `${o.receivedAt ? `came ${shortDate(o.receivedAt)}` : `expected ${dayShort(o.expected)}`}, ${usdShort(o.total)}`}
    columns={[
      { name: "Order", cell: (o) => <><span className="block font-medium">{o.number}</span><span className="block truncate text-soft">{supplier ? o.supplier : o.lines.map((l) => l.name).join(", ")}</span></> },
      ...(supplier ? [{ name: "Items", from: "lg" as const, cell: (o: PurchaseOrder) => <span className="line-clamp-1 max-w-72">{o.lines.map((l) => l.name).join(", ")}</span> }] : []),
      { name: "Expected", from: "md", cell: (o) => (o.receivedAt ? <span className="text-soft">came {shortDate(o.receivedAt)}</span> : <span className={cn(o.late && "font-medium text-bad-ink")}>{dayShort(o.expected)}{o.late && ", late"}</span>) },
      { name: "Total", from: "md", right: true, cell: (o) => <span className="figure">{usd(o.total)}</span> },
      { name: "State", right: true, cell: (o) => <StateTag of={PURCHASES} value={o.status} /> },
    ]}
  />
);

export function NewPurchase({ supplierId = "", first, onClose }: { supplierId?: string; first?: Item; onClose: () => void }) {
  const router = useRouter();
  const [supplier, setSupplier] = useState(supplierId);
  const { data: list } = api.useSuppliersQuery();
  const { data } = api.useSupplierQuery(supplier, { skip: !supplier });
  const [lines, setLines] = useState<{ itemId: string; qty: string }[]>(first ? [{ itemId: first.id, qty: String(first.reorderQty || "") }] : []);
  const [send, setSend] = useState(true);
  const [add, { isLoading, error }] = api.useAddPurchaseMutation();
  const items = data?.items ?? [];
  const total = lines.reduce((n, l) => n + Math.round((Number(l.qty) || 0) * (items.find((i) => i.id === l.itemId)?.cost ?? 0)), 0);
  const change = (i: number, part: Partial<(typeof lines)[number]>) => setLines((all) => all.map((l, j) => (i === j ? { ...l, ...part } : l)));
  const left = items.filter((i) => !lines.some((l) => l.itemId === i.id));
  return (
    <FormDialog open wide onClose={onClose} title="New purchase order" submit={send ? "Send the order" : "Save the draft"} busy={isLoading} error={otherError(error, ["supplierId"])}
      onSubmit={async () => {
        const made = await add({ supplierId: supplier, send, lines: lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })) });
        if (!("data" in made) || !made.data) return;
        toast.success(`${made.data.number} is ${send ? "sent" : "saved"}`);
        router.push(`/app/purchase-orders/${made.data.id}`);
      }}>
      <PickField label="Supplier" value={supplier} onChange={(v) => { setSupplier(v); setLines([]); }} error={errorOf(error, "supplierId")} options={(list?.suppliers ?? []).map((s) => ({ value: s.id, label: `${s.name}, ${plural(s.leadDays, "day")}` }))} />
      {data && (
        <div className="grid gap-3">
          {lines.map((l, i) => {
            const item = items.find((x) => x.id === l.itemId);
            return (
              <div key={l.itemId} className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-xl bg-muted p-3 sm:grid-cols-[1fr_9rem_6rem_auto]">
                <div className="min-w-0 self-center text-sm max-sm:col-span-2"><p className="truncate font-medium">{item?.name}</p><p className="text-xs text-soft">{item && `${amount(item.onHand - item.reserved, item.unit)} free, ${usd(item.cost)} per ${item.unit}`}</p></div>
                <TextField label="Amount" inputMode="decimal" after={item?.unit} value={l.qty} onChange={(e) => change(i, { qty: e.target.value })} />
                <p className="figure pb-2.5 text-right text-sm font-medium max-sm:hidden">{usd(Math.round((Number(l.qty) || 0) * (item?.cost ?? 0)))}</p>
                <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove ${item?.name}`} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            );
          })}
          {left.length > 0 && <PickField label={lines.length ? "Add another item" : "Add an item"} value="" onChange={(v) => v && setLines([...lines, { itemId: v, qty: String(items.find((i) => i.id === v)?.reorderQty || "") }])} options={left.map((i) => ({ value: i.id, label: `${i.name}${i.level === "OK" ? "" : ", low"}` }))} />}
          <div className="flex items-baseline justify-between border-t pt-3"><span className="text-sm text-soft">Total</span><span className="numeral text-xl">{usd(total)}</span></div>
          <SwitchField label="Send it now" hint="Off keeps it as a draft." checked={send} onChange={setSend} />
        </div>
      )}
    </FormDialog>
  );
}

export function PurchasePage({ id }: { id: string }) {
  const q = api.usePurchaseQuery(id);
  const can = useCan();
  const [move, { isLoading }] = api.useMovePurchaseMutation();
  const [dialog, setDialog] = useState<"receive" | "cancel" | null>(null);
  return (
    <>
      <BackLink href="/app/purchasing">Purchase orders</BackLink>
      <Load q={q}>
        {(o) => {
          const here = o.lines.reduce((n, l) => n + l.received * l.price, 0) / (o.lines.reduce((n, l) => n + l.qty * l.price, 0) || 1);
          return (
            <>
              <PageHead title={<span className="flex flex-wrap items-center gap-3">{o.number}<StateTag of={PURCHASES} value={o.status} />{o.late && <Late />}</span>} note={`${o.supplier}, written by ${o.createdBy} on ${date(o.createdAt)}`}>
                {can("purchasing", "edit") && o.status === "DRAFT" && <Button size="lg" disabled={isLoading} onClick={() => act(move({ id, action: "SEND" }), `${o.number} is sent`)}><Send />Send</Button>}
                {can("inventory", "edit") && ["SENT", "PARTIAL"].includes(o.status) && <Button size="lg" onClick={() => setDialog("receive")}><PackageCheck />Receive goods</Button>}
                {can("purchasing", "edit") && ["DRAFT", "SENT"].includes(o.status) && <Button size="lg" variant="ghost" onClick={() => setDialog("cancel")}><Ban />Cancel</Button>}
              </PageHead>
              <Figures className="xl:grid-cols-3">
                <Figure icon={Wallet} label="Total" value={usd(o.total)}>{plural(o.lines.length, "item")}</Figure>
                <Figure icon={Truck} label={o.receivedAt ? "Came" : "Expected"} value={o.receivedAt ? shortDate(o.receivedAt) : dayShort(o.expected)}>{o.receivedAt ? `promised for ${dayShort(o.expected)}` : o.late ? "it should be here by now" : "as the supplier promised"}</Figure>
                <Figure icon={PackageCheck} label="Received" value={share(here)}><Progress value={here} className="mt-1" /></Figure>
              </Figures>
              <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[1fr_22rem]">
                <ListTable label="Items" rows={o.lines} href={can("inventory") ? (l) => `/app/inventory/${l.itemId}` : undefined} small={(l) => `${amount(l.received, l.unit)} of ${amount(l.qty, l.unit)} received`}
                  columns={[{ name: "Item", cell: (l) => <><span className="block truncate font-medium">{l.name}</span><span className="text-xs text-soft">{l.sku}</span></> }, { name: "Ordered", from: "md", right: true, cell: (l) => <span className="figure">{amount(l.qty, l.unit)}</span> }, { name: "Received", from: "md", right: true, cell: (l) => <span className="figure">{amount(l.received, l.unit)}</span> }, { name: "Price", from: "lg", right: true, cell: (l) => <span className="figure text-soft">{usd(l.price)}</span> }, { name: "Sum", right: true, cell: (l) => <span className="figure font-medium">{usd(Math.round(l.qty * l.price))}</span> }]} />
                <div className="grid gap-3 sm:gap-4">
                  <Panel title="Supplier"><dl><Row label="Name"><LinkRow href={`/app/suppliers/${o.supplierId}`}>{o.supplier}</LinkRow></Row><Row label="Written by">{o.createdBy}</Row></dl></Panel>
                  <Panel title="History"><History target={`purchase-orders/${o.id}`} /></Panel>
                </div>
              </div>
              {dialog === "receive" && <ReceiveForm o={o} onClose={() => setDialog(null)} />}
              <Confirm open={dialog === "cancel"} onClose={() => setDialog(null)} title={`Cancel ${o.number}?`} action="Cancel the order" busy={isLoading} onConfirm={async () => { await act(move({ id, action: "CANCEL" }), `${o.number} is cancelled`); setDialog(null); }}>{o.status === "SENT" ? `${o.supplier} already has it, so tell them too.` : "The draft stays in the list as cancelled."}</Confirm>
            </>
          );
        }}
      </Load>
    </>
  );
}

function ReceiveForm({ o, onClose }: { o: PurchaseOrder; onClose: () => void }) {
  const [receive, { isLoading, error }] = api.useReceiveMutation();
  const open = o.lines.filter((l) => l.received < l.qty);
  const { values, text } = useForm<Record<string, string>>(Object.fromEntries(open.map((l) => [l.id, String(Math.round((l.qty - l.received) * 100) / 100)])));
  return (
    <FormDialog open onClose={onClose} title="Receive goods" note="Count what really came. Each line becomes a lot on the shelf." submit="Put on the shelf" busy={isLoading} error={otherError(error, [])}
      onSubmit={async () => (await act(receive({ id: o.id, lines: open.map((l) => ({ lineId: l.id, qty: Number(values[l.id] || 0) })).filter((l) => l.qty > 0) }), "The goods are on the shelf")) && onClose()}>
      {open.map((l) => <TextField key={l.id} label={l.name} inputMode="decimal" after={l.unit} hint={`${amount(l.qty - l.received, l.unit)} still to come`} {...text(l.id)} />)}
    </FormDialog>
  );
}

export function Suppliers() {
  const q = api.useSuppliersQuery();
  const can = useCan();
  const [adding, setAdding] = useState(false);
  return (
    <Section part="Purchasing" action={can("purchasing", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New supplier</Button>}>
      <Load q={q} rows={1}>
        {({ suppliers }) => suppliers.length ? (
          <ListTable
            label="Suppliers" rows={suppliers} href={(s) => `/app/suppliers/${s.id}`} small={(s) => `${share(s.onTime)} on time, ${plural(s.leadDays, "day")}`}
            columns={[
              { name: "Supplier", cell: (s) => <><span className="block font-medium">{s.name}</span><span className="block text-xs text-soft">{s.city}</span></> },
              { name: "Contact", from: "lg", cell: (s) => s.contact },
              { name: "Delivers in", from: "md", cell: (s) => plural(s.leadDays, "day") },
              { name: "On time", from: "md", cell: (s) => <span className="flex items-center gap-2"><Progress value={s.onTime} tone={s.onTime < 0.85 ? "warn" : "lime"} className="w-16" /><span className="figure">{share(s.onTime)}</span></span> },
              { name: "Open orders", from: "lg", right: true, cell: (s) => <span className="figure">{count(s.openOrders)}</span> },
              { name: "Bought in a year", right: true, cell: (s) => <span className="figure font-medium">{usdShort(s.spent)}</span> },
            ]}
          />
        ) : <Empty title="No suppliers yet">Add the first one to order material.</Empty>}
      </Load>
      {adding && <SupplierForm onClose={() => setAdding(false)} />}
    </Section>
  );
}
function SupplierForm({ s, onClose }: { s?: Supplier; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSaveSupplierMutation();
  const { values, text } = useForm({ name: s?.name ?? "", contact: s?.contact ?? "", email: s?.email ?? "", city: s?.city ?? "", leadDays: String(s?.leadDays ?? 7) });
  return (
    <FormDialog open onClose={onClose} title={s ? "Change the supplier" : "New supplier"} submit="Save" busy={isLoading} error={otherError(error, ["name", "contact", "email", "city", "leadDays"])} onSubmit={async () => { if ("data" in (await save({ id: s?.id ?? "", ...values, leadDays: Number(values.leadDays) }))) onClose(); }}>
      <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Contact" error={errorOf(error, "contact")} {...text("contact")} /><TextField label="City" error={errorOf(error, "city")} {...text("city")} /></div>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} /><TextField label="Delivers in" inputMode="numeric" after="days" error={errorOf(error, "leadDays")} {...text("leadDays")} /></div>
    </FormDialog>
  );
}

export function SupplierPage({ id }: { id: string }) {
  const q = api.useSupplierQuery(id);
  const can = useCan();
  const [dialog, setDialog] = useState<"edit" | "buy" | null>(null);
  return (
    <>
      <BackLink href="/app/purchasing/suppliers">Suppliers</BackLink>
      <Load q={q}>
        {({ supplier: s, items, orders }) => (
          <>
            <PageHead title={s.name} note={`${s.city}${s.contact ? `, ${s.contact}` : ""}`}>
              {can("purchasing", "edit") && <><Button size="lg" onClick={() => setDialog("buy")}><ShoppingCart />Order</Button><Button size="lg" variant="ghost" onClick={() => setDialog("edit")}><Pencil />Change</Button></>}
            </PageHead>
            <Figures>
              <Figure icon={Clock3} label="On time" value={share(s.onTime)}>of the deliveries in a year</Figure>
              <Figure icon={Truck} label="Delivers in" value={plural(s.leadDays, "day")}>as agreed</Figure>
              <Figure icon={Wallet} label="Bought in a year" value={usdShort(s.spent)}>{plural(s.openOrders, "open order")}</Figure>
              <Figure icon={Mail} label="Email" value={s.email ? <a href={`mailto:${s.email}`} className="ring-focus block truncate rounded-sm text-base underline decoration-quiet underline-offset-4">{s.email}</a> : "–"} />
            </Figures>
            <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
              <div className="min-w-0"><h2 className="mb-3 font-semibold">Purchase orders</h2>{orders.length ? <PurchaseList orders={orders} supplier={false} /> : <Empty title="Nothing ordered yet" />}</div>
              <Panel title="What we buy here"><ul className="text-sm">{items.map((i) => <li key={i.id} className="flex justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0"><LinkRow href={`/app/inventory/${i.id}`}>{i.name}</LinkRow><span className="block text-xs text-soft">{amount(i.onHand - i.reserved, i.unit)} free</span></span><span className="figure shrink-0 font-medium">{usd(i.cost)}</span></li>)}</ul>{!items.length && <p className="text-sm text-soft">No item names this supplier yet.</p>}</Panel>
            </div>
            {dialog === "edit" && <SupplierForm s={s} onClose={() => setDialog(null)} />}
            {dialog === "buy" && <NewPurchase supplierId={s.id} onClose={() => setDialog(null)} />}
          </>
        )}
      </Load>
    </>
  );
}
