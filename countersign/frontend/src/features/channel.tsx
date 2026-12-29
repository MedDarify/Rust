"use client";

import { CircleDollarSign, ReceiptText, RefreshCw, ShoppingCart, Undo2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { TrendArea } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { ChannelIcon, Delta, Empty, Figure, Figures, Load, PageHead, Panel, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { ago, num, usd, usdRound } from "@/lib/format";
import { useCan, useChannel, useSend, type ChannelDetail } from "@/lib/queries";
import type { Channel } from "@/lib/types";
import { feeOf, LINK } from "./channels";

export function ChannelPage() {
  const { id } = useParams<{ id: string }>();
  const q = useChannel(id);
  return <><BackLink href="/app/channels">Channels</BackLink><Load q={q}>{(d) => <Page d={d} />}</Load></>;
}

function Page({ d }: { d: ChannelDetail }) {
  const { channel: c, stats: s } = d;
  const router = useRouter();
  const may = useCan("approver");
  const admin = useCan("admin");
  const sync = useSend();
  const off = useSend<{ removed: boolean }>();
  const [leaving, setLeaving] = useState(false);
  return (
    <>
      <PageHead title={<span className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-lg bg-sheet"><ChannelIcon kind={c.kind} className="size-5.5" /></span>{c.name}<Tag tone={LINK[c.status].tone}>{LINK[c.status].label}</Tag></span>} note={c.last_sync_at ? `Synced ${ago(c.last_sync_at)}` : "Not synced yet"}>
        {admin && c.status !== "disconnected" && <Button size="lg" variant="ghost" onClick={() => setLeaving(true)}>Turn off</Button>}
        {may && <Button size="lg" disabled={sync.isPending} onClick={() => sync.mutate({ path: `/channels/${c.id}/sync` }, { onSuccess: () => toast.success(c.status === "connected" ? `${c.name} synced` : `${c.name} is on again`) })}><RefreshCw className={sync.isPending ? "animate-spin" : undefined} />{c.status === "connected" ? "Sync now" : "Turn on and sync"}</Button>}
      </PageHead>
      {c.error && <p role="alert" className="mb-4 rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad-ink">{c.error}</p>}
      <Figures className="mb-4">
        <Figure icon={CircleDollarSign} tone="ink" label="Sales, last 30 days" value={usdRound(s.revenue_cents)}><Delta value={s.change} note="on the 30 before" /></Figure>
        <Figure icon={ShoppingCart} tone="brand" label="Orders" value={num(s.orders)}>{s.orders ? `${usdRound(s.revenue_cents / s.orders)} each` : undefined}</Figure>
        <Figure icon={ReceiptText} tone="warn" label="Fees" value={usdRound(s.fee_cents)}>{feeOf(c.fee_bps)} of each sale</Figure>
        <Figure icon={Undo2} tone="plain" label="Refunded orders" value={num(s.refunds)}>{s.orders ? `${((s.refunds / s.orders) * 100).toFixed(1)}% of orders` : undefined}</Figure>
      </Figures>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-3">
          <Panel title="Sales each day"><TrendArea now={d.days.map((x) => x.cents)} before={d.days.map((x) => x.before_cents)} label={`Sales on ${c.name}`} /></Panel>
          {d.listings.length === 0 ? <Empty title="Nothing sold here yet" /> : (
            <ListTable
              label={`Products on ${c.name}`}
              rows={d.listings}
              href={(p) => `/app/products/${p.id}`}
              columns={[
                { name: "Product", cell: (p) => <span className="flex items-center gap-3"><ProductArt art={p.art} tint={p.tint} /><span className="truncate font-medium">{p.name}</span></span> },
                { name: "Price", from: "md", right: true, cell: (p) => <span className="figure">{usd(p.price_cents)}</span> },
                { name: "Shown as in stock", from: "xl", right: true, cell: (p) => <span className="figure">{num(Math.max(0, p.on_hand - c.buffer_units))}</span> },
                { name: "Sold", from: "md", right: true, cell: (p) => <span className="figure">{num(p.units)}</span> },
                { name: "Sales", from: "md", right: true, cell: (p) => <span className="figure font-medium">{usdRound(p.revenue_cents)}</span> },
                { name: "Left after fee", right: true, cell: (p) => <span className="figure">{usdRound(p.profit_cents)}</span> },
              ]}
            />
          )}
        </div>
        <Settings key={JSON.stringify(c)} c={c} />
      </div>
      <Confirm open={leaving} onClose={() => setLeaving(false)} title={`Turn off ${c.name}?`} action="Turn off" busy={off.isPending} onConfirm={() => off.mutate({ path: `/channels/${c.id}`, method: "DELETE" }, { onSuccess: (r) => { setLeaving(false); toast(`${c.name} is off`); if (r.removed) router.push("/app/channels"); } })}>Its past orders stay in your books. You can turn it on again later.</Confirm>
    </>
  );
}

function Settings({ c }: { c: Channel }) {
  const may = useCan("admin");
  const send = useSend({ quiet: true });
  const f = useForm({ fee: String(c.fee_bps / 100), buffer: String(c.buffer_units), sync: c.sync_stock });
  const v = f.values;
  const fee = /^\d+(\.\d{1,2})?$/.test(v.fee.trim()) ? Math.round(Number(v.fee) * 100) : -1;
  const changed = v.fee !== String(c.fee_bps / 100) || v.buffer !== String(c.buffer_units) || v.sync !== c.sync_stock;
  return (
    <Panel title="Settings">
      <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: `/channels/${c.id}`, method: "PATCH", body: { fee_bps: fee, buffer_units: /^\d+$/.test(v.buffer.trim()) ? Number(v.buffer) : -1, sync_stock: v.sync } }, { onSuccess: () => toast.success("Settings saved") }); }}>
        <SwitchField label="Share stock counts" hint="Shows this channel how many units are left." checked={v.sync} disabled={!may} onChange={(x) => f.set("sync", x)} />
        <TextField label="Units to hold back" inputMode="numeric" after="units" disabled={!may} hint="Kept off this channel, so two buyers don't get the last one." error={errorOf(send.error, "buffer_units")} {...f.text("buffer")} />
        <TextField label="Fee" inputMode="decimal" after="%" disabled={!may} hint="Used for margins and by the Pricing agent." error={errorOf(send.error, "fee_bps")} {...f.text("fee")} />
        {may ? changed && <SubmitButton busy={send.isPending} className="justify-self-start">Save settings</SubmitButton> : <p className="text-sm text-soft">Only admins change channels.</p>}
      </form>
    </Panel>
  );
}
