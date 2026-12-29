"use client";

import { CircleDollarSign, Download, PackageOpen, Plus, ShoppingCart, Trash2, Truck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { Spark } from "@/components/charts/charts";
import { ChannelIcon, Choices, Delta, Empty, Figure, Figures, Load, Loading, PageHead, Pager, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { ago, num, usd, usdRound } from "@/lib/format";
import { useSettled } from "@/lib/hooks";
import { STATUS } from "@/lib/names";
import { useCan, useChannels, useMe, useOrders, useOrderStats, useProducts, useSend } from "@/lib/queries";
import type { OrderRow } from "@/lib/types";

const FILTERS = [
  { value: "", label: "All" },
  { value: "attention", label: "Needs a look" },
  { value: "paid", label: "To ship" },
  { value: "held", label: "On hold" },
  { value: "shipped", label: "Shipped" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Cancelled" },
];

export function OrdersPage() {
  return <Suspense fallback={<Loading />}><Orders /></Suspense>;
}

function Orders() {
  const params = useSearchParams();
  const [status, setStatus] = useState(() => params.get("status") ?? "");
  const [channel, setChannel] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const settled = useSettled(q);
  const orders = useOrders({ channel, status, q: settled, page });
  const stats = useOrderStats().data;
  const prefix = useMe().data?.store.order_prefix;
  const may = useCan("approver");
  const pick = (f: () => void) => { f(); setPage(0); };
  return (
    <>
      <PageHead title="Orders" note="From every channel, newest first.">
        <Button size="lg" variant="outline" nativeButton={false} render={<a href="/api/orders/export" download />}><Download />Export</Button>
        {may && <Button size="lg" onClick={() => setAdding(true)}><Plus />New order</Button>}
      </PageHead>
      {stats && (
        <Figures className="mb-5">
          <Figure icon={ShoppingCart} tone="brand" label="Orders this week" value={num(stats.orders)} chart={<Spark values={stats.orders_daily.slice(-14)} className="max-sm:hidden" />}><Delta value={stats.orders_change} note="on last week" /></Figure>
          <Figure icon={CircleDollarSign} tone="ink" label="Sales this week" value={usdRound(stats.revenue_cents)} chart={<Spark values={stats.revenue_daily.slice(-14)} className="max-sm:hidden" />}><Delta value={stats.revenue_change} note="on last week" /></Figure>
          <Figure icon={PackageOpen} tone="warn" label="Waiting to ship" value={num(stats.to_ship)}>{stats.attention ? `${num(stats.attention)} orders need a look` : "None need a look"}</Figure>
          <Figure icon={Truck} tone="plain" label="Shipped on time" value={stats.on_time === null ? "None yet" : `${stats.on_time}%`}>Within 2 days, last 30 days</Figure>
        </Figures>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Choices label="Status" value={status} onChange={(v) => pick(() => setStatus(v))} options={FILTERS} />
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <PickField label="Channel" className="w-44 [&_[data-slot=select-trigger]]:h-8! [&_label]:sr-only" value={channel || "all"} onChange={(v) => pick(() => setChannel(v === "all" ? "" : v))} options={[{ value: "all", label: "Every channel" }, ...(orders.data?.channels ?? []).map((c) => ({ value: c.channel as string, label: `${c.name} (${num(c.n)})` }))]} />
          <SearchField label="Number, name or city" value={q} onChange={(v) => pick(() => setQ(v))} className="flex-1 sm:w-56" />
        </div>
      </div>
      <Load q={orders}>
        {(p) => (
          <div className={cn(orders.isPlaceholderData && "opacity-60 transition-opacity")}>
            {p.orders.length === 0 ? (
              <Empty title={settled || status || channel ? "No orders match" : "No orders yet"}>{settled || status || channel ? "Try another word or fewer filters." : "Orders show up here as your channels bring them in."}</Empty>
            ) : (
              <ListTable
                label="Orders"
                rows={p.orders}
                href={(o) => `/app/orders/${o.id}`}
                small={(o) => <>{o.channel_name}, {ago(o.placed_at)}</>}
                columns={[
                  { name: "Order", cell: (o) => <span className="flex items-center gap-3"><ProductArt art={o.art} tint={o.tint} /><span className="min-w-0"><span className="block truncate font-medium">{prefix}-{o.number}</span><span className="block truncate text-soft">{itemsOf(o)}</span></span></span> },
                  { name: "Customer", from: "md", cell: (o) => <><span className="block truncate">{o.customer}</span><span className="block truncate text-soft">{o.city}</span></> },
                  { name: "Channel", from: "lg", cell: (o) => <span className="inline-flex items-center gap-2 whitespace-nowrap"><ChannelIcon kind={o.channel} className="size-4 text-soft" />{o.channel_name}</span> },
                  { name: "Placed", from: "md", cell: (o) => <span className="whitespace-nowrap text-soft">{ago(o.placed_at)}{o.express && <span className="block text-ink">Express</span>}</span> },
                  { name: "Risk", from: "xl", right: true, cell: (o) => <span className={cn("figure", o.risk >= 60 ? "font-semibold text-bad-ink" : "text-soft")}>{o.risk}</span> },
                  { name: "Total", from: "md", right: true, cell: (o) => <Total o={o} /> },
                  { name: "Status", right: true, cell: (o) => <span className="grid justify-items-end gap-1"><Tag tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Tag><span className="md:hidden"><Total o={o} /></span></span> },
                ]}
              />
            )}
            <Pager page={p.page} pages={p.pages} onChange={setPage} />
          </div>
        )}
      </Load>
      {adding && <NewOrder onClose={() => setAdding(false)} />}
    </>
  );
}

const itemsOf = (o: OrderRow) => (o.item ? (o.units > 1 ? `${o.item}, ${num(o.units)} units` : o.item) : "No items");
const Total = ({ o }: { o: OrderRow }) => <span className="figure font-medium whitespace-nowrap">{usd(o.total_cents)}{o.refunded_cents > 0 && <span className="block text-xs font-normal text-soft">{usd(o.refunded_cents)} back</span>}</span>;

/** An order taken by phone or in person. */
function NewOrder({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const channels = useChannels().data?.channels ?? [];
  const products = useProducts().data ?? [];
  const send = useSend<{ id: string; number: string }>({ quiet: true });
  const form = useForm({ customer_name: "", customer_email: "", ship_city: "", express: false, channel_id: "" });
  const [lines, setLines] = useState([{ product_id: "", qty: "1" }]);
  const channel = form.values.channel_id || channels[0]?.channel.id || "";
  const change = (i: number, patch: Partial<(typeof lines)[number]>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (products.find((p) => p.id === l.product_id)?.price_cents ?? 0) * (Number(l.qty) || 0), 0);
  const fields = ["customer_name", "customer_email", "ship_city", "channel_id", "items"];
  return (
    <FormDialog
      open wide onClose={onClose} title="New order" note="For an order you took yourself, by phone or in person." submit={total ? `Create order for ${usd(total)}` : "Create order"} busy={send.isPending} error={otherError(send.error, fields)}
      onSubmit={() => send.mutate({ path: "/orders", body: { ...form.values, channel_id: channel || null, items: lines.filter((l) => l.product_id).map((l) => ({ product_id: l.product_id, qty: /^\d+$/.test(l.qty) ? Number(l.qty) : 0 })) } }, { onSuccess: (o) => { toast.success(`Order ${o.number} created`); router.push(`/app/orders/${o.id}`); } })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Customer name" autoFocus error={errorOf(send.error, "customer_name")} {...form.text("customer_name")} />
        <TextField label="Email" type="email" error={errorOf(send.error, "customer_email")} {...form.text("customer_email")} />
        <TextField label="Ship to city" error={errorOf(send.error, "ship_city")} {...form.text("ship_city")} />
        <PickField label="Channel" value={channel} onChange={(v) => form.set("channel_id", v)} options={channels.map((c) => ({ value: c.channel.id, label: c.channel.name }))} error={errorOf(send.error, "channel_id")} />
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">Products</legend>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2">
            <PickField label={`Product ${i + 1}`} value={l.product_id} onChange={(v) => change(i, { product_id: v })} options={products.map((p) => ({ value: p.id, label: `${p.name}, ${usd(p.price_cents)} (${p.on_hand} left)` }))} />
            <TextField label="Units" inputMode="numeric" value={l.qty} onChange={(e) => change(i, { qty: e.target.value })} />
            <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove product ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}><Trash2 /></Button>
          </div>
        ))}
        {errorOf(send.error, "items") && <p role="alert" className="text-sm text-destructive">{errorOf(send.error, "items")}</p>}
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setLines((ls) => [...ls, { product_id: "", qty: "1" }])}><Plus />Add a product</Button>
      </fieldset>
      <SwitchField label="Express shipping" checked={form.values.express} onChange={(v) => form.set("express", v)} />
    </FormDialog>
  );
}
