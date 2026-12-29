"use client";

import { Boxes, CircleSlash, ClipboardList, Coins, Lock, LockOpen, PackageOpen, Pencil, Plus, ShoppingCart, Warehouse } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ShelfLine } from "@/components/charts/charts";
import { BackLink } from "@/components/shared/back-link";
import { Choices, Empty, Figure, Figures, Filter, Load, PageHead, Pager, Panel, Row, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { History } from "@/components/shared/history";
import { ListTable } from "@/components/shared/list-table";
import { Progress } from "@/components/shared/pieces";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { amount, centsOf, count, moneyText, plural, usd, usdShort } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { ITEMS, LEVELS, LOTS, MOVES, picks, PURCHASES } from "@/lib/names";
import { ago, clock, date, dayShort, shortDate } from "@/lib/time";
import type { Item, Lot, Movement } from "@/lib/types";
import { api } from "@/store/api";
import { LinkRow } from "./production";
import { NewPurchase } from "./purchasing";

/** What nobody reserved yet and quality did not lock. */
const freeOf = (i: Item) => i.onHand - i.reserved - i.held;

export function Stock() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [level, setLevel] = useParam<"" | "LOW">("level", "", ["", "LOW"]);
  const [kind, setKind] = useParam<string>("kind", "", Object.keys(ITEMS));
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const q = api.useItemsQuery({ q: calm, kind, level, page });
  return (
    <Section part="Inventory" action={can("inventory", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />New item</Button>}>
      <Load q={q} rows={2}>
        {({ items, total, value, low }) => (
          <>
            <Figures className="mb-4 xl:grid-cols-3">
              <Figure icon={Coins} label="Value on the shelves" value={usdShort(value)}>material, parts and finished goods</Figure>
              <Figure icon={CircleSlash} label="Running low" value={count(low)}>{low ? "at or below the reorder point" : "every shelf holds enough"}</Figure>
              <Figure icon={Boxes} label={calm || kind || level ? "Items found" : "Items"} value={count(total)}>{kind ? ITEMS[kind].toLowerCase() : "of all kinds"}</Figure>
            </Figures>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Choices label="Level" value={level} onChange={(v) => { setLevel(v); setPage(0); }} options={[{ value: "", label: "All" }, { value: "LOW", label: "Running low", count: low }]} />
              <Filter label="Kind" value={kind} onChange={(v) => { setKind(v); setPage(0); }} options={picks(ITEMS)} all="Every kind" />
              <SearchField label="Number or name" className="w-full sm:ml-auto sm:w-72" value={typed} onChange={(v) => { setTyped(v); setPage(0); }} />
            </div>
            {items.length ? (
              <>
                <ListTable
                  label="Items" rows={items} href={(i) => `/app/inventory/${i.id}`}
                  small={(i) => `${amount(freeOf(i), i.unit)} free of ${amount(i.onHand, i.unit)}`}
                  columns={[
                    { name: "Item", cell: (i) => <><span className="block truncate font-medium">{i.name}</span><span className="block truncate text-xs text-soft">{i.sku}, {ITEMS[i.kind]?.toLowerCase()}</span></> },
                    { name: "Bin", from: "xl", cell: (i) => i.bin || "–" },
                    { name: "In stock", from: "md", right: true, cell: (i) => <span className="figure">{amount(i.onHand, i.unit)}</span> },
                    { name: "Free", from: "md", right: true, cell: (i) => <span className="figure font-medium">{amount(freeOf(i), i.unit)}</span> },
                    { name: "On the way", from: "lg", right: true, cell: (i) => <span className="figure text-soft">{i.onOrder ? amount(i.onOrder, i.unit) : "–"}</span> },
                    { name: "Lasts", from: "lg", right: true, cell: (i) => <span className="figure">{i.daysLeft == null ? "–" : plural(i.daysLeft, "day")}</span> },
                    { name: "Value", from: "xl", right: true, cell: (i) => <span className="figure">{usdShort(Math.round(i.onHand * i.cost))}</span> },
                    { name: "Level", right: true, cell: (i) => (i.kind === "FINISHED" && !i.reorderAt ? <Tag>Made to order</Tag> : <StateTag of={LEVELS} value={i.level} />) },
                  ]}
                />
                <Pager page={page} pages={Math.ceil(total / 30)} onChange={setPage} />
              </>
            ) : <Empty title="No item matches">Try another word, or look at every kind.</Empty>}
          </>
        )}
      </Load>
      {adding && <ItemForm onClose={() => setAdding(false)} />}
    </Section>
  );
}

function ItemForm({ item, onClose }: { item?: Item; onClose: () => void }) {
  const { data } = api.useSuppliersQuery(undefined, { skip: !useCan()("purchasing") });
  const [save, { isLoading, error }] = api.useSaveItemMutation();
  const [wrong, setWrong] = useState("");
  const { values, set, text } = useForm({ sku: item?.sku ?? "", name: item?.name ?? "", kind: item?.kind ?? "RAW", unit: item?.unit ?? "pcs", cost: item ? moneyText(item.cost) : "", reorderAt: String(item?.reorderAt ?? 0), reorderQty: String(item?.reorderQty ?? 0), bin: item?.bin ?? "", supplierId: item?.supplierId ?? "" });
  const fields = ["sku", "name", "unit", "cost", "reorderAt", "reorderQty", "bin", "supplierId", "kind"];
  return (
    <FormDialog open wide onClose={onClose} title={item ? "Change the item" : "New item"} submit="Save" busy={isLoading} error={otherError(error, fields)}
      onSubmit={async () => {
        const cost = centsOf(values.cost);
        setWrong(cost === null ? "Enter an amount, such as 4.50." : "");
        if (cost === null) return;
        const saved = await save({ id: item?.id ?? "", ...values, cost, reorderAt: Number(values.reorderAt), reorderQty: Number(values.reorderQty), supplierId: values.supplierId || undefined });
        if ("data" in saved) onClose();
      }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]"><TextField label="Number" placeholder="AL-6061-PL" error={errorOf(error, "sku")} {...text("sku")} /><TextField label="Name" error={errorOf(error, "name")} {...text("name")} /></div>
      <div className="grid gap-4 sm:grid-cols-3"><PickField label="Kind" value={values.kind} onChange={(v) => set("kind", v)} options={picks(ITEMS).filter((o) => o.value !== "FINISHED")} error={errorOf(error, "kind")} /><TextField label="Unit" placeholder="kg" error={errorOf(error, "unit")} {...text("unit")} /><TextField label="Cost per unit" before="$" inputMode="decimal" error={wrong || errorOf(error, "cost")} {...text("cost")} /></div>
      <div className="grid gap-4 sm:grid-cols-3"><TextField label="Order again at" inputMode="decimal" after={values.unit} error={errorOf(error, "reorderAt")} {...text("reorderAt")} /><TextField label="Order how much" inputMode="decimal" after={values.unit} error={errorOf(error, "reorderQty")} {...text("reorderQty")} /><TextField label="Bin" placeholder="R1-02" error={errorOf(error, "bin")} {...text("bin")} /></div>
      {data && <PickField label="Supplier" value={values.supplierId} onChange={(v) => set("supplierId", v)} options={data.suppliers.map((s) => ({ value: s.id, label: s.name }))} error={errorOf(error, "supplierId")} />}
    </FormDialog>
  );
}

function CountForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useCountItemMutation();
  const { values, text } = useForm({ counted: String(item.onHand), reason: "" });
  const diff = Number(values.counted) - item.onHand;
  return (
    <FormDialog open onClose={onClose} title={`Count ${item.name}`} note={`The system says ${amount(item.onHand, item.unit)} in bin ${item.bin || "–"}.`} submit="Save the count" busy={isLoading} error={otherError(error, ["counted", "reason"])}
      onSubmit={async () => { if ("data" in (await save({ id: item.id, counted: Number(values.counted), reason: values.reason }))) onClose(); }}>
      <TextField label="What is really there" inputMode="decimal" after={item.unit} error={errorOf(error, "counted")} hint={diff ? `That is ${amount(Math.abs(diff), item.unit)} ${diff > 0 ? "more" : "less"}, worth ${usd(Math.round(Math.abs(diff) * item.cost))}.` : undefined} {...text("counted")} />
      <TextField label="Why it differs" placeholder="Yearly count" error={errorOf(error, "reason")} {...text("reason")} />
    </FormDialog>
  );
}

export function ItemPage({ id }: { id: string }) {
  const q = api.useItemQuery(id);
  const can = useCan();
  const [dialog, setDialog] = useState<"edit" | "count" | "buy" | null>(null);
  return (
    <>
      <BackLink href="/app/inventory">Stock</BackLink>
      <Load q={q}>
        {({ item: i, lots, movements, madeOf, usedIn, balance, orders }) => (
          <>
            <PageHead title={<span className="flex flex-wrap items-center gap-3">{i.name}<StateTag of={LEVELS} value={i.level} /></span>} note={`${i.sku}, ${ITEMS[i.kind]?.toLowerCase()}`}>
              {can("purchasing", "edit") && i.supplierId && <Button size="lg" onClick={() => setDialog("buy")}><ShoppingCart />Order more</Button>}
              {can("inventory", "edit") && <><Button size="lg" variant="outline" onClick={() => setDialog("count")}><ClipboardList />Count</Button>{i.kind !== "FINISHED" && <Button size="lg" variant="ghost" onClick={() => setDialog("edit")}><Pencil />Change</Button>}</>}
            </PageHead>
            <Figures>
              <Figure icon={Boxes} label="In stock" value={amount(i.onHand, i.unit)}>{usd(Math.round(i.onHand * i.cost))} at {usd(i.cost)} per {i.unit}</Figure>
              <Figure icon={PackageOpen} label="Free" value={amount(freeOf(i), i.unit)}>{amount(i.reserved, i.unit)} reserved{i.held ? `, ${amount(i.held, i.unit)} on hold` : ""}</Figure>
              <Figure icon={ShoppingCart} label="On the way" value={i.onOrder ? amount(i.onOrder, i.unit) : "Nothing"}>{i.supplier ? `${i.supplier} needs ${plural(i.leadDays, "day")}` : "made here"}</Figure>
              <Figure icon={CircleSlash} label="Lasts" value={i.daysLeft == null ? "–" : plural(i.daysLeft, "day")}>{i.daysLeft == null ? "not used in the last 60 days" : "at the pace of the last 60 days"}</Figure>
            </Figures>
            <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[1fr_22rem]">
              <div className="grid min-w-0 gap-3 sm:gap-4">
                <Panel icon={Warehouse} title="Stock in the last 90 days"><ShelfLine days={balance} reorderAt={i.reorderAt} unit={i.unit} /></Panel>
                <h2 className="mt-2 font-semibold">Movements</h2>
                <Moves rows={movements.slice(0, 12)} short />
              </div>
              <div className="grid min-w-0 gap-3 sm:gap-4">
                <Panel title="Where and when"><dl><Row label="Bin">{i.bin || "–"}</Row><Row label="Order again at">{amount(i.reorderAt, i.unit)}</Row><Row label="Order how much">{amount(i.reorderQty, i.unit)}</Row>{i.supplierId && <Row label="Supplier">{can("purchasing") ? <LinkRow href={`/app/suppliers/${i.supplierId}`}>{i.supplier}</LinkRow> : i.supplier}</Row>}</dl></Panel>
                {lots.length > 0 && <Panel title="Lots" note="The oldest is used first"><ul className="text-sm">{lots.map((l) => <li key={l.id} className="border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><p className="flex justify-between gap-3"><span className="font-medium">{l.code}</span><span className="figure">{amount(l.qty, l.unit)}</span></p><Progress value={l.qty / (l.received || 1)} tone={l.status === "HOLD" ? "warn" : "lime"} className="my-1.5" /><p className="text-xs text-soft">{l.source}, {shortDate(l.receivedAt)}{l.status === "HOLD" && ", on hold"}</p></li>)}</ul></Panel>}
                {orders.length > 0 && can("purchasing") && <Panel title="Purchase orders"><ul className="text-sm">{orders.slice(0, 5).map((o) => <li key={o.id} className="flex items-center justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><span><LinkRow href={`/app/purchase-orders/${o.id}`}>{o.number}</LinkRow><span className="block text-xs text-soft">{o.receivedAt ? `came ${shortDate(o.receivedAt)}` : `expected ${dayShort(o.expected)}`}</span></span><StateTag of={PURCHASES} value={o.status} /></li>)}</ul></Panel>}
                {madeOf.length > 0 && <Panel title="Made of" note="For one piece"><Bom lines={madeOf} /></Panel>}
                {usedIn.length > 0 && <Panel title="Used in" note="For one piece"><Bom lines={usedIn.map((l) => ({ ...l, unit: i.unit }))} /></Panel>}
                <Panel title="History"><History target={`inventory/${i.id}`} /></Panel>
              </div>
            </div>
            {dialog === "edit" && <ItemForm item={i} onClose={() => setDialog(null)} />}
            {dialog === "count" && <CountForm item={i} onClose={() => setDialog(null)} />}
            {dialog === "buy" && <NewPurchase supplierId={i.supplierId} first={i} onClose={() => setDialog(null)} />}
          </>
        )}
      </Load>
    </>
  );
}
const Bom = ({ lines }: { lines: { itemId: string; name: string; sku: string; unit: string; qty: number }[] }) => <ul className="text-sm">{lines.map((l) => <li key={l.itemId} className="flex justify-between gap-3 border-b py-2.5 first:pt-0 last:border-0 last:pb-0"><LinkRow href={`/app/inventory/${l.itemId}`}>{l.name}</LinkRow><span className="figure shrink-0 font-medium">{amount(l.qty, l.unit)}</span></li>)}</ul>;

export function Lots() {
  const can = useCan();
  const { typed, setTyped, calm } = useSearchText();
  const [status, setStatus] = useParam<"" | "OK" | "HOLD">("status", "", ["", "OK", "HOLD"]);
  const q = api.useLotsQuery({ q: calm, status });
  const [locking, setLocking] = useState<Lot | null>(null);
  const [save, { isLoading }] = api.useSetLotMutation();
  return (
    <Section part="Inventory" note="Every delivery and every finished batch is a lot, so a bad one can be found again.">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Choices label="Show" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, { value: "OK", label: "Free to use" }, { value: "HOLD", label: "On hold" }]} />
        <SearchField label="Lot, item or source" className="w-full sm:ml-auto sm:w-72" value={typed} onChange={setTyped} />
      </div>
      <Load q={q} rows={1}>
        {({ lots }) => lots.length ? (
          <ListTable
            label="Lots" rows={lots} small={(l) => `${l.itemName}, ${amount(l.qty, l.unit)}`}
            columns={[
              { name: "Lot", cell: (l) => <span className="font-medium">{l.code}</span> },
              { name: "Item", from: "md", cell: (l) => <LinkRow href={`/app/inventory/${l.itemId}`}>{l.itemName}</LinkRow> },
              { name: "From", from: "lg", cell: (l) => <>{l.source}<span className="block text-xs text-soft">{date(l.receivedAt)}</span></> },
              { name: "Left", from: "md", right: true, cell: (l) => <span className="figure">{amount(l.qty, l.unit)} <span className="text-soft">of {count(l.received)}</span></span> },
              { name: "State", right: true, cell: (l) => <span className="flex items-center justify-end gap-2"><StateTag of={LOTS} value={l.status} />{can("inventory", "edit") && <Button variant="ghost" size="icon" disabled={isLoading} aria-label={l.status === "OK" ? `Put ${l.code} on hold` : `Free ${l.code}`} title={l.status === "OK" ? "Put on hold" : "Free it"} onClick={() => (l.status === "OK" ? setLocking(l) : act(save({ id: l.id, status: "OK", reason: "" }), `${l.code} is free to use`))}>{l.status === "OK" ? <Lock /> : <LockOpen />}</Button>}</span> },
            ]}
          />
        ) : <Empty title="No lot matches">Try a lot number, an item, or the purchase order it came with.</Empty>}
      </Load>
      {locking && <HoldLot lot={locking} onClose={() => setLocking(null)} />}
    </Section>
  );
}
function HoldLot({ lot, onClose }: { lot: Lot; onClose: () => void }) {
  const [save, { isLoading, error }] = api.useSetLotMutation();
  const { values, text } = useForm({ reason: "" });
  return (
    <FormDialog open onClose={onClose} title={`Put ${lot.code} on hold`} note={`${amount(lot.qty, lot.unit)} of ${lot.itemName}. No work order can take it until it is free again.`} submit="Hold it" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => { if ("data" in (await save({ id: lot.id, status: "HOLD", reason: values.reason }))) onClose(); }}>
      <AreaField label="Why" error={errorOf(error, "reason")} {...text("reason")} />
    </FormDialog>
  );
}

function Moves({ rows, short }: { rows: Movement[]; short?: boolean }) {
  if (!rows.length) return <Empty title="Nothing has moved yet" />;
  return (
    <ListTable
      label="Movements" rows={rows} small={(m) => `${m.ref}, ${shortDate(m.at)}`}
      columns={[
        { name: short ? "What" : "Item", cell: (m) => (short ? <StateTag of={MOVES} value={m.kind} /> : <LinkRow href={`/app/inventory/${m.itemId}`}>{m.itemName}</LinkRow>) },
        ...(short ? [] : [{ name: "What", from: "md" as const, cell: (m: Movement) => <StateTag of={MOVES} value={m.kind} /> }]),
        { name: "For", from: "md", cell: (m) => m.ref },
        { name: "By", from: "lg", cell: (m) => m.actor },
        { name: "When", from: "md", cell: (m) => <time dateTime={m.at} title={ago(m.at)}>{shortDate(m.at)}, {clock(m.at)}</time> },
        { name: "Amount", right: true, cell: (m) => <span className={cn("figure font-medium whitespace-nowrap", m.qty > 0 && "text-good")}>{m.qty > 0 ? "+" : "−"}{amount(Math.abs(m.qty), m.unit)}</span> },
        { name: "Left", from: "md", right: true, cell: (m) => <span className="figure text-soft">{amount(m.balance, m.unit)}</span> },
      ]}
    />
  );
}
export function Movements() {
  const { typed, setTyped, calm } = useSearchText();
  const [kind, setKind] = useParam<string>("kind", "", Object.keys(MOVES));
  const [page, setPage] = useState(0);
  const q = api.useMovementsQuery({ q: calm, kind, page });
  return (
    <Section part="Inventory" note="Everything that came onto a shelf or left it. Lines are only added, never changed.">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Filter label="Kind of movement" value={kind} onChange={(v) => { setKind(v); setPage(0); }} options={picks(MOVES)} all="All movements" />
        <SearchField label="Item, order or person" className="w-full sm:ml-auto sm:w-72" value={typed} onChange={(v) => { setTyped(v); setPage(0); }} />
      </div>
      <Load q={q} rows={1}>{({ movements, total }) => <><Moves rows={movements} /><Pager page={page} pages={Math.ceil(total / 30)} onChange={setPage} /></>}</Load>
    </Section>
  );
}
