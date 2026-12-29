"use client";

import { Boxes, CircleDollarSign, Hourglass, Pencil, Tag as TagIcon, Truck } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { NamedBars, ShelfChart, TrendArea } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Figure, Figures, Load, PageHead, Panel, Row, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, TextField } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { Button } from "@/components/ui/button";
import { day, num, plural, usd, usdRound } from "@/lib/format";
import { useCan, useProduct, useSend, type ProductDetail } from "@/lib/queries";
import { coverOf, PurchaseActions, STATE } from "./products";
import { ProductForm } from "./product-form";

export function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const q = useProduct(id);
  return <><BackLink href="/app/products">Products</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

const units = (n: number) => plural(Math.round(n), "unit");

function Page({ d }: { d: ProductDetail }) {
  const p = d.product;
  const may = useCan("approver");
  const [open, setOpen] = useState<"edit" | "reorder" | null>(null);
  const margin = p.price_cents ? Math.round(((p.price_cents - p.cost_cents) / p.price_cents) * 100) : 0;
  const diff = p.rival_price_cents === null ? null : p.price_cents - p.rival_price_cents;
  const sold = d.channels.reduce((s, c) => s + c.revenue_cents, 0);
  return (
    <>
      <PageHead title={<span className="flex items-center gap-4"><ProductArt art={p.art} tint={p.tint} className="size-16 rounded-lg" /><span>{p.name}<span className="mt-1 flex items-center gap-2 font-normal tracking-normal"><Tag tone={STATE[p.state].tone}>{STATE[p.state].label}</Tag><span className="text-sm text-soft">{p.sku}, {p.category}</span></span></span></span>}>
        {may && <Button size="lg" variant="outline" onClick={() => setOpen("edit")}><Pencil />Edit</Button>}
        {may && <Button size="lg" onClick={() => setOpen("reorder")}><Truck />Order more</Button>}
      </PageHead>
      <Figures className="mb-4">
        <Figure icon={TagIcon} tone="ink" label="Price" value={usd(p.price_cents)}>{margin}% margin before fees</Figure>
        <Figure icon={Boxes} tone="brand" label="On the shelf" value={num(p.on_hand)}>{p.inbound ? `${num(p.inbound)} more on the way` : "Nothing on the way"}</Figure>
        <Figure icon={Hourglass} tone="warn" label="Lasts" value={coverOf(p)}>Selling {p.pace.toFixed(1)} a day</Figure>
        <Figure icon={CircleDollarSign} tone="plain" label="Sales, last 30 days" value={usdRound(sold)}>{units(d.channels.reduce((s, c) => s + c.units, 0))}</Figure>
      </Figures>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-3">
          <Panel title="Units sold each day" note={`Last ${d.daily.length} days`}><TrendArea now={d.daily} format={units} label={`Units of ${p.name} sold each day`} /></Panel>
          <Panel title="What is left on the shelf" note={`If it keeps selling like this. ${p.supplier || "The supplier"} takes ${plural(p.lead_days, "day")} to deliver.`}><ShelfChart without={d.shelf} /></Panel>
          <Panel title="What happened"><LogList lines={d.log} /></Panel>
        </div>
        <div className="grid gap-3">
          <Panel title="Where it sells" note="Last 30 days">
            {d.channels.length ? <NamedBars items={d.channels.map((c) => ({ name: c.name, value: c.revenue_cents, label: usdRound(c.revenue_cents), note: `${units(c.units)}, ${usdRound(c.fee_cents)} in fees` }))} /> : <p className="text-sm text-soft">No sales in the last 30 days.</p>}
          </Panel>
          {p.rival_name && p.rival_price_cents !== null && diff !== null && (
            <Panel title="Other shops">
              <dl><Row label={p.rival_name}>{usd(p.rival_price_cents)}</Row><Row label="You">{usd(p.price_cents)}</Row></dl>
              <p className="mt-2 text-sm text-soft">{diff === 0 ? "Same price as yours." : `You are ${usd(Math.abs(diff))} ${diff > 0 ? "above" : "below"} them.`}</p>
            </Panel>
          )}
          <Panel title="Supplier orders">
            {d.purchase_orders.length ? (
              <ul className="grid">
                {d.purchase_orders.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2.5 text-sm first:pt-0 last:border-0"><span><span className="block font-medium">{units(o.qty)}</span><span className="text-soft">PO-{o.number}, {o.status === "sent" ? `due ${day(o.expected_at)}` : o.status}</span></span><PurchaseActions o={o} /></li>)}
              </ul>
            ) : <p className="text-sm text-soft">None yet.</p>}
          </Panel>
          <Panel title="Details">
            <dl><Row label="Supplier">{p.supplier || "Not set"}</Row><Row label="Costs you">{usd(p.cost_cents)}</Row><Row label="Delivery time">{plural(p.lead_days, "day")}</Row>{p.category === "Wear" && <Row label="Size guide">{p.has_size_guide ? "Yes" : "Missing"}</Row>}</dl>
            <p className="mt-3 text-sm text-soft">{p.description || "No description yet."}</p>
          </Panel>
        </div>
      </div>
      {open === "edit" && <ProductForm product={p} onClose={() => setOpen(null)} />}
      {open === "reorder" && <Reorder d={d} onClose={() => setOpen(null)} />}
    </>
  );
}

function Reorder({ d, onClose }: { d: ProductDetail; onClose: () => void }) {
  const p = d.product;
  const send = useSend({ quiet: true });
  // Enough for the delivery time and four weeks after it.
  const [qty, setQty] = useState(String(Math.max(10, Math.ceil((p.pace * (p.lead_days + 28) - p.on_hand - p.inbound) / 10) * 10)));
  const n = /^\d+$/.test(qty) ? Number(qty) : 0;
  return (
    <FormDialog open onClose={onClose} title={`Order more of ${p.name}`} note={`From ${p.supplier || "your supplier"}, about ${plural(p.lead_days, "day")} to deliver. Countersign writes the order down. Send it to the supplier yourself.`} submit={n ? `Order for ${usd(n * p.cost_cents)}` : "Order"} busy={send.isPending} error={otherError(send.error, ["quantity"])}
      onSubmit={() => send.mutate({ path: `/products/${p.id}/reorder`, body: { quantity: n } }, { onSuccess: () => { toast.success(`${num(n)} units ordered`); onClose(); } })}>
      <TextField label="Units" inputMode="numeric" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} error={errorOf(send.error, "quantity")} hint={p.pace > 0 && n ? `Lasts about ${plural(Math.round((p.on_hand + p.inbound + n) / p.pace), "day")} with what you have` : undefined} />
    </FormDialog>
  );
}
