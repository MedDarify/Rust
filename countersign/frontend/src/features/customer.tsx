"use client";

import { CalendarDays, CircleDollarSign, Mail, ShoppingCart, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { BackLink } from "@/components/shared/back-link";
import { Empty, Figure, Figures, Load, PageHead, Panel, PersonMark, Tag } from "@/components/shared/bits";
import { AreaField, errorOf } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { ago, dateTime, day, num, plural, usd, usdRound } from "@/lib/format";
import { STATUS } from "@/lib/names";
import { useCan, useCustomer, useMe, useSend, type CustomerDetail } from "@/lib/queries";
import { MessageForm } from "./message-form";

export function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const q = useCustomer(id);
  return <><BackLink href="/app/customers">Customers</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

function Page({ d }: { d: CustomerDetail }) {
  const { customer: c, totals: t } = d;
  const prefix = useMe().data?.store.order_prefix;
  const may = useCan("approver");
  const [writing, setWriting] = useState(false);
  return (
    <>
      <PageHead title={<span className="flex items-center gap-4"><PersonMark name={c.name} className="size-14 bg-sheet text-lg" /><span className="min-w-0">{c.name}<span className="mt-0.5 block text-sm font-normal tracking-normal break-all text-soft">{c.email}, {c.city}</span></span></span>}>
        <Tag tone={c.marketing_ok ? "good" : "plain"}>{c.marketing_ok ? "Agreed to get email" : "No marketing email"}</Tag>
        {may && <Button size="lg" onClick={() => setWriting(true)}><Mail />Write</Button>}
      </PageHead>
      <Figures className="mb-4">
        <Figure icon={CircleDollarSign} tone="ink" label="Spent" value={usdRound(t.spent_cents)} />
        <Figure icon={ShoppingCart} tone="brand" label="Orders" value={num(t.orders)}>{t.orders ? `${usdRound(t.spent_cents / t.orders)} each` : undefined}</Figure>
        <Figure icon={CalendarDays} tone="plain" label="Last order" value={t.last_order_at ? ago(t.last_order_at) : "Never"} />
        <Figure icon={Undo2} tone="warn" label="Refunds" value={num(t.refunds)}>Customer since {day(c.created_at)}</Figure>
      </Figures>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-3">
          {d.orders.length ? (
            <ListTable
              label={`Orders of ${c.name}`}
              rows={d.orders}
              href={(o) => `/app/orders/${o.id}`}
              columns={[
                { name: "Order", cell: (o) => <><span className="block font-medium">{prefix}-{o.number}</span><span className="block text-soft">{ago(o.placed_at)}</span></> },
                { name: "Channel", from: "md", cell: (o) => o.channel_name },
                { name: "Total", right: true, cell: (o) => <span className="figure font-medium">{usd(o.total_cents)}</span> },
                { name: "Status", right: true, cell: (o) => <Tag tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Tag> },
              ]}
            />
          ) : <Empty title="No orders yet" />}
          <Panel title="Messages" note="Saved here. Email is not connected yet.">
            {d.messages.length ? (
              <ul>{d.messages.map((m) => <li key={m.id} className="border-b py-3 first:pt-0 last:border-0 last:pb-0"><p className="font-medium">{m.subject}</p><p className="mt-1 text-sm whitespace-pre-line text-ink/85">{m.body}</p><p className="mt-1 text-xs text-soft">{m.sent_by}, {dateTime(m.created_at)}</p></li>)}</ul>
            ) : <p className="text-sm text-soft">Nobody wrote to {c.name} yet.</p>}
          </Panel>
        </div>
        <div className="grid gap-3">
          <Panel title="Buys most">
            {d.liked.length ? <ul className="grid gap-3">{d.liked.map((p) => <li key={p.id} className="flex items-center gap-3 text-sm"><ProductArt art={p.art} tint={p.tint} /><Link href={`/app/products/${p.id}`} className="min-w-0 flex-1 truncate font-medium underline-offset-4 hover:underline">{p.name}</Link><span className="text-soft">{plural(p.units, "unit")}</span></li>)}</ul> : <p className="text-sm text-soft">Nothing yet.</p>}
          </Panel>
          <Note key={c.note} id={c.id} note={c.note} may={may} />
        </div>
      </div>
      {writing && <MessageForm path={`/customers/${c.id}/message`} to={c.name} people={1} onClose={() => setWriting(false)} />}
    </>
  );
}

function Note({ id, note, may }: { id: string; note: string; may: boolean }) {
  const [text, setText] = useState(note);
  const send = useSend({ quiet: true });
  return (
    <Panel title="Note" note="Only your team sees it.">
      <AreaField label="Note about this customer" className="[&_label]:sr-only" value={text} disabled={!may} placeholder="Prefers to be called, not emailed" onChange={(e) => setText(e.target.value)} error={errorOf(send.error, "note")} />
      {may && text !== note && <Button className="mt-3" disabled={send.isPending} onClick={() => send.mutate({ path: `/customers/${id}`, method: "PATCH", body: { note: text } }, { onSuccess: () => toast.success("Note saved") })}>Save note</Button>}
    </Panel>
  );
}
