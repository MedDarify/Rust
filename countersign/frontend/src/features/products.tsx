"use client";

import { Boxes, FileUp, Hourglass, LayoutGrid, List, PackageCheck, Plus, TriangleAlert, Warehouse, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { ProductArt } from "@/components/art/product-art";
import { Spark } from "@/components/charts/charts";
import { Choices, Empty, Figure, Figures, Load, Loading, PageHead, SearchField, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { day, num, plural, usd, usdRound } from "@/lib/format";
import type { Tone } from "@/lib/names";
import { useCan, useProducts, usePurchaseOrders, useSend } from "@/lib/queries";
import type { ProductRow, PurchaseOrder } from "@/lib/types";
import { ProductForm } from "./product-form";

export const STATE: Record<ProductRow["state"], { label: string; tone: Tone }> = {
  out: { label: "Sold out", tone: "bad" },
  low: { label: "Running low", tone: "warn" },
  fine: { label: "Enough", tone: "good" },
  over: { label: "Too much", tone: "plain" },
  still: { label: "Not selling", tone: "plain" },
};
export const coverOf = (p: ProductRow) => (p.on_hand === 0 ? "None left" : p.cover_days === null ? "No sales yet" : p.cover_days > 365 ? "Over a year" : plural(Math.floor(p.cover_days), "day"));
const marginOf = (p: ProductRow) => (p.price_cents ? Math.round(((p.price_cents - p.cost_cents) / p.price_cents) * 100) : 0);

export function ProductsPage() {
  return <Suspense fallback={<Loading />}><Products /></Suspense>;
}

function Products() {
  const router = useRouter();
  const view = useSearchParams().get("view") === "supplies" ? "supplies" : "all";
  const may = useCan("approver");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  return (
    <>
      <PageHead title="Products" note={view === "all" ? "What you sell, and how long each one will last." : "Orders you sent to suppliers. Receive one when the boxes arrive."}>
        {may && <Button size="lg" variant="outline" onClick={() => setImporting(true)}><FileUp />Import</Button>}
        {may && <Button size="lg" onClick={() => setAdding(true)}><Plus />Add product</Button>}
      </PageHead>
      <Choices className="mb-4" label="View" value={view} onChange={(v) => router.replace(v === "supplies" ? "/app/products?view=supplies" : "/app/products")} options={[{ value: "all", label: "Products" }, { value: "supplies", label: "Supplier orders" }]} />
      {view === "all" ? <Shelf onImport={may ? () => setImporting(true) : undefined} /> : <Supplies />}
      {adding && <ProductForm onClose={() => setAdding(false)} />}
      {importing && <Import onClose={() => setImporting(false)} />}
    </>
  );
}

function Shelf({ onImport }: { onImport?: () => void }) {
  const products = useProducts();
  const [q, setQ] = useState("");
  const [state, setState] = useState<ProductRow["state"] | "all">("all");
  const [cards, setCards] = useState(false);
  const all = useMemo(() => products.data ?? [], [products.data]);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((p) => (state === "all" || p.state === state) && words.every((w) => `${p.name} ${p.sku} ${p.category} ${p.supplier}`.toLowerCase().includes(w)));
  }, [all, q, state]);
  const n = (s: ProductRow["state"]) => all.filter((p) => p.state === s).length;
  return (
    <Load q={products}>
      {() => all.length === 0 ? <Empty title="No products yet" action={onImport && <Button onClick={onImport}>Import from a file</Button>}>Bring them in from a spreadsheet, or add them one at a time.</Empty> : (
        <>
          <Figures className="mb-5">
            <Figure icon={Boxes} tone="brand" label="Products" value={num(all.length)} />
            <Figure icon={Warehouse} tone="ink" label="Stock at cost" value={usdRound(all.reduce((s, p) => s + p.on_hand * p.cost_cents, 0))} />
            <Figure icon={TriangleAlert} tone="warn" label="Running low or sold out" value={num(n("low") + n("out"))}>{plural(all.filter((p) => p.inbound > 0).length, "product")} on the way</Figure>
            <Figure icon={Hourglass} tone="plain" label="Money in slow stock" value={usdRound(all.filter((p) => p.state === "over" || p.state === "still").reduce((s, p) => s + p.on_hand * p.cost_cents, 0))}>Over 120 days, or no sales</Figure>
          </Figures>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Choices label="Stock" value={state} onChange={setState} options={[{ value: "all" as const, label: "All", count: all.length }, ...(["out", "low", "fine", "over", "still"] as const).filter((s) => n(s)).map((s) => ({ value: s, label: STATE[s].label, count: n(s) }))]} />
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <SearchField label="Name, SKU or supplier" value={q} onChange={setQ} className="flex-1 sm:w-60" />
              <Button variant="ghost" size="icon" aria-label={cards ? "Show as a list" : "Show as cards"} onClick={() => setCards((c) => !c)}>{cards ? <List /> : <LayoutGrid />}</Button>
            </div>
          </div>
          {shown.length === 0 ? <Empty title="No products match">Try another word or fewer filters.</Empty> : cards ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {shown.map((p) => (
                <li key={p.id} className="relative rounded-xl bg-sheet lift p-3">
                  <ProductArt art={p.art} tint={p.tint} className="aspect-square size-auto w-full rounded-lg [&_svg]:size-[70%]" />
                  <Link href={`/app/products/${p.id}`} className="mt-3 block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{p.name}</Link>
                  <p className="figure mt-0.5 text-sm text-soft">{usd(p.price_cents)}, {num(p.on_hand)} left</p>
                  <div className="mt-2"><Tag tone={STATE[p.state].tone}>{STATE[p.state].label}</Tag></div>
                </li>
              ))}
            </ul>
          ) : (
            <ListTable
              label="Products"
              rows={shown}
              href={(p) => `/app/products/${p.id}`}
              columns={[
                { name: "Product", cell: (p) => <span className="flex items-center gap-3"><ProductArt art={p.art} tint={p.tint} /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-soft">{p.sku}</span></span></span> },
                { name: "Last 14 days", from: "lg", cell: (p) => <span className="flex items-end gap-3"><Spark values={p.daily} className="h-7" /><span className="figure text-soft">{num(p.sold_14)} sold</span></span> },
                { name: "Price", from: "md", right: true, cell: (p) => <span className="figure font-medium">{usd(p.price_cents)}</span> },
                { name: "Margin", from: "xl", right: true, cell: (p) => <span className="figure">{marginOf(p)}%</span> },
                { name: "On the shelf", from: "md", right: true, cell: (p) => <span className="figure whitespace-nowrap">{num(p.on_hand)}{p.inbound > 0 && <span className="block text-xs text-soft">{num(p.inbound)} coming</span>}</span> },
                { name: "Lasts", from: "lg", right: true, cell: (p) => <span className="figure whitespace-nowrap">{coverOf(p)}</span> },
                { name: "State", right: true, cell: (p) => <span className="grid justify-items-end gap-1"><Tag tone={STATE[p.state].tone}>{STATE[p.state].label}</Tag><span className="figure text-xs text-soft md:hidden">{num(p.on_hand)} left</span></span> },
              ]}
            />
          )}
        </>
      )}
    </Load>
  );
}

const PO: Record<PurchaseOrder["status"], { label: string; tone: Tone }> = { sent: { label: "On its way", tone: "warn" }, received: { label: "Received", tone: "good" }, cancelled: { label: "Cancelled", tone: "plain" } };

function Supplies() {
  const orders = usePurchaseOrders();
  return (
    <Load q={orders}>
      {(list) => list.length === 0 ? <Empty title="No supplier orders yet">Sign a reorder slip, or order more from a product&apos;s page.</Empty> : (
        <ul className="overflow-hidden rounded-xl bg-sheet lift">
          {list.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 last:border-0 sm:px-5">
              <ProductArt art={o.art} tint={o.tint} />
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/app/products/${o.product_id}`} className="font-medium underline-offset-4 hover:underline">{num(o.qty)} units of {o.product}</Link>
                <p className="text-sm text-soft">PO-{o.number}, {o.supplier}. {o.status === "sent" ? `Due ${day(o.expected_at)}` : `Sent ${day(o.created_at)}`}</p>
              </div>
              <span className="figure font-medium">{usd(o.qty * o.unit_cost_cents)}</span>
              <Tag tone={PO[o.status].tone}>{PO[o.status].label}</Tag>
              <PurchaseActions o={o} />
            </li>
          ))}
        </ul>
      )}
    </Load>
  );
}

export function PurchaseActions({ o }: { o: PurchaseOrder }) {
  const send = useSend();
  const may = useCan("approver");
  if (o.status !== "sent" || !may) return null;
  return (
    <span className="flex gap-1">
      <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate({ path: `/purchase-orders/${o.id}/receive` }, { onSuccess: () => toast.success(`${num(o.qty)} units are on the shelf`) })}><PackageCheck />Receive</Button>
      <Button variant="ghost" size="icon" aria-label={`Cancel PO-${o.number}`} disabled={send.isPending} onClick={() => send.mutate({ path: `/purchase-orders/${o.id}/cancel` }, { onSuccess: () => toast(`PO-${o.number} cancelled. Tell ${o.supplier} too.`) })}><X /></Button>
    </span>
  );
}

const SAMPLE = "sku,name,category,supplier,price,cost,on_hand,lead_days\nMUG-01,Stoneware mug,Kitchen,Oslo Clay,24,9,120,12";

function Import({ onClose }: { onClose: () => void }) {
  const send = useSend<{ added: number; updated: number; problems: string[] }>({ quiet: true });
  const [csv, setCsv] = useState("");
  const [over, setOver] = useState(false);
  const read = async (file: File | undefined) => file && setCsv(await file.text());
  const r = send.data;
  return (
    <FormDialog
      open wide onClose={onClose} title="Import products" submit={r?.problems.length ? "Import again" : "Import"} busy={send.isPending} error={otherError(send.error, ["csv"])}
      note="A CSV file with a first line of column names. It needs sku, name and price. A product with a SKU you already have is updated."
      onSubmit={() => send.mutate({ path: "/products/import", body: { csv } }, { onSuccess: (x) => { toast.success(`${x.added} added, ${x.updated} updated`); if (!x.problems.length) onClose(); } })}
    >
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); }}
        className={cn("grid cursor-pointer justify-items-center gap-1 rounded-lg border border-dashed border-input px-4 py-6 text-center text-sm focus-within:ring-3 focus-within:ring-ring/50", over && "bg-warn-soft")}
      >
        <FileUp className="size-5 text-soft" aria-hidden />
        <span className="font-medium">Choose a file, or drop it here</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => read(e.target.files?.[0])} />
      </label>
      <AreaField label="Or paste the rows" rows={6} value={csv} spellCheck={false} placeholder={SAMPLE} className="[&_textarea]:font-mono [&_textarea]:text-xs" error={errorOf(send.error, "csv")} hint="Other columns you can use: category, supplier, cost, on_hand, lead_days, description" onChange={(e) => setCsv(e.target.value)} />
      {r && r.problems.length > 0 && (
        <div role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad-ink">
          <p className="font-medium">{plural(r.problems.length, "line")} had a problem and was left out</p>
          <ul className="mt-1 max-h-40 overflow-y-auto">{r.problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
    </FormDialog>
  );
}
