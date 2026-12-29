"use client";

import { Inbox, Pause, Play, Truck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { BackLink } from "@/components/shared/back-link";
import { ChannelIcon, Load, PageHead, Panel, PersonMark, Row, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { SlipCard } from "@/components/slip/slip-card";
import { Button } from "@/components/ui/button";
import { dateTime, fromCents, plural, toCents, usd } from "@/lib/format";
import { STATUS } from "@/lib/names";
import { useCan, useMe, useOrder, useSend } from "@/lib/queries";
import type { OrderDetail } from "@/lib/types";

export function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const q = useOrder(id);
  return <><BackLink href="/app/orders">Orders</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

function Page({ d }: { d: OrderDetail }) {
  const { order: o, customer, channel, lines } = d;
  const prefix = useMe().data?.store.order_prefix;
  const may = useCan("approver");
  const send = useSend({ quiet: true });
  const [open, setOpen] = useState<"ship" | "refund" | "cancel" | null>(null);
  const [tracking, setTracking] = useState("");
  const left = o.total_cents - o.refunded_cents;
  const [amount, setAmount] = useState(fromCents(d.refund?.status === "open" ? d.refund.amount_cents : left));
  const name = `${prefix}-${o.number}`;
  const act = (action: string, body: unknown, said: string) =>
    send.mutate({ path: `/orders/${o.id}/${action}`, body }, { onSuccess: () => { setOpen(null); toast.success(said); }, onError: (e) => { if (!e.field) toast.error(e.message); } });
  const show = (what: typeof open) => { send.reset(); setOpen(what); };
  const cost = lines.reduce((s, l) => s + l.cost_cents * l.qty, 0);
  const fee = Math.round((left * channel.fee_bps) / 10_000);
  return (
    <>
      <PageHead title={<span className="flex flex-wrap items-center gap-3">{name}<Tag tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Tag>{o.express && <Tag>Express</Tag>}</span>} note={`Placed ${dateTime(o.placed_at)} on ${channel.name}`}>
        {may && (
          <>
            {left > 0 && o.status !== "cancelled" && <Button size="lg" variant="ghost" onClick={() => show("refund")}>Refund</Button>}
            {(o.status === "paid" || o.status === "held") && <Button size="lg" variant="ghost" onClick={() => show("cancel")}>Cancel order</Button>}
            {o.status === "paid" && <Button size="lg" variant="outline" disabled={send.isPending} onClick={() => act("hold", {}, `${name} is on hold`)}><Pause />Hold</Button>}
            {o.status === "held" && <Button size="lg" disabled={send.isPending} onClick={() => act("release", {}, `${name} can ship`)}><Play />Release</Button>}
            {o.status === "paid" && <Button size="lg" onClick={() => show("ship")}><Truck />Mark shipped</Button>}
          </>
        )}
      </PageHead>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-3">
          {d.slip && <Panel title="Waiting for you" icon={Inbox}><SlipCard slip={d.slip} /></Panel>}
          <Panel title="Items">
            <ul>
              {lines.map((l) => (
                <li key={l.product_id} className="flex items-center gap-3 border-b py-3 first:pt-0">
                  <ProductArt art={l.art} tint={l.tint} className="size-12" />
                  <div className="min-w-0 flex-1"><Link href={`/app/products/${l.product_id}`} className="font-medium underline-offset-4 hover:underline">{l.name}</Link><p className="text-sm text-soft">{l.sku}</p></div>
                  <p className="figure text-right text-sm"><span className="block font-medium">{usd(l.unit_cents * l.qty)}</span><span className="text-soft">{l.qty} at {usd(l.unit_cents)}</span></p>
                </li>
              ))}
            </ul>
            <dl className="ml-auto max-w-xs pt-2">
              <Row label="Total">{usd(o.total_cents)}</Row>
              {o.refunded_cents > 0 && <Row label="Refunded">-{usd(o.refunded_cents)}</Row>}
              {o.status !== "cancelled" && (
                <>
                  <Row label="What the items cost you">{usd(cost)}</Row>
                  <Row label={`${channel.name} fee`}>{usd(fee)}</Row>
                  <Row label="Left for you">{usd(left - cost - fee)}</Row>
                </>
              )}
            </dl>
          </Panel>
          <Panel title="What happened"><LogList lines={d.log} empty="Nothing yet besides the order itself." /></Panel>
        </div>
        <div className="grid gap-3">
          {d.refund && (
            <Panel title="Refund request" action={<Tag tone={d.refund.status === "open" ? "warn" : "plain"}>{{ open: "Open", approved: "Paid back", declined: "Declined" }[d.refund.status]}</Tag>}>
              <p className="font-medium">{d.refund.reason}, {usd(d.refund.amount_cents)}</p>
              <p className="mt-1 text-sm text-soft">{d.refund.note}</p>
            </Panel>
          )}
          <Panel title="Customer">
            <Link href={`/app/customers/${customer.id}`} className="flex items-center gap-3 rounded-lg outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"><PersonMark name={customer.name} className="size-10" /><span className="min-w-0"><span className="block font-medium">{customer.name}</span><span className="block truncate text-sm text-soft">{customer.email}</span></span></Link>
            <dl className="mt-3 border-t pt-1"><Row label="Orders so far">{plural(d.history.orders, "order")}</Row><Row label="Spent">{usd(d.history.spent_cents)}</Row></dl>
          </Panel>
          <Panel title="Shipping">
            <dl><Row label="To">{o.ship_city}</Row><Row label="Speed">{o.express ? "Express" : "Standard"}</Row><Row label="Tracking">{o.tracking ?? "Not shipped"}</Row>{o.shipped_at && <Row label="Shipped">{dateTime(o.shipped_at)}</Row>}<Row label="Channel"><span className="inline-flex items-center gap-1.5"><ChannelIcon kind={channel.kind} className="size-4" />{channel.name}</span></Row></dl>
          </Panel>
          <Panel title="Risk" action={<span className={cn("figure text-lg font-semibold", o.risk >= 60 ? "text-bad-ink" : "text-good")}>{o.risk} of 100</span>}>
            {o.risk_notes.length ? <ul className="grid list-disc gap-1 pl-4 text-sm">{o.risk_notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p className="text-sm text-soft">Nothing odd about this order.</p>}
          </Panel>
        </div>
      </div>
      <FormDialog open={open === "ship"} onClose={() => setOpen(null)} title={`Mark ${name} as shipped`} submit="Mark shipped" busy={send.isPending} error={otherError(send.error, ["tracking"])} onSubmit={() => act("ship", { tracking }, `${name} marked as shipped`)}>
        <TextField label="Tracking number" autoFocus value={tracking} onChange={(e) => setTracking(e.target.value)} error={errorOf(send.error, "tracking")} />
      </FormDialog>
      <FormDialog open={open === "refund"} onClose={() => setOpen(null)} danger title={`Refund ${name}`} note="Countersign writes the refund down. Pay the money back in your payment provider." submit={toCents(amount) > 0 ? `Refund ${usd(toCents(amount))}` : "Refund"} busy={send.isPending} error={otherError(send.error, ["amount"])} onSubmit={() => act("refund", { amount_cents: toCents(amount) || 0 }, "Refund saved")}>
        <TextField label="Amount" before="$" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Up to ${usd(left)}`} error={errorOf(send.error, "amount")} />
      </FormDialog>
      <Confirm open={open === "cancel"} onClose={() => setOpen(null)} title={`Cancel ${name}?`} action="Cancel order" busy={send.isPending} onConfirm={() => act("cancel", {}, `${name} cancelled`)}>The items go back on the shelf. This can&apos;t be undone. If the customer already paid, return {usd(left)} in your payment provider.</Confirm>
    </>
  );
}
