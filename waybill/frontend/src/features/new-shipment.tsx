"use client";

import { Boxes, FileUp, Loader2, MapPin, Snowflake, TriangleAlert, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { Orb } from "@/components/art/logo";
import { MapKey, MapView } from "@/components/map/map-view";
import { AreaField, errorOf, otherError, PickField, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Card, Figure, Panel } from "@/components/shared/bits";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { AxleBars } from "./shipment";
import { act } from "@/lib/act";
import { count, km, mad, plural } from "@/lib/format";
import { useCalm } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import { addDays, length, today } from "@/lib/time";
import type { NewShipment as Order } from "@/lib/types";
import { api } from "@/store/api";
import { toast } from "sonner";

const FIELDS = ["customerId", "po", "fromSite", "toSite", "day", "pickupFrom", "pickupTo", "dropDay", "dropFrom", "dropTo", "pallets", "kg", "goods", "tempSet", "rate", "instructions"];
const start = () => ({ customerId: "", po: "", fromSite: "", toSite: "", day: addDays(today(), 1), pickupFrom: "07:00", pickupTo: "09:00", dropDay: addDays(today(), 1), dropFrom: "", dropTo: "", pallets: "", kg: "", goods: "", cold: false, tempSet: "", rate: "", priority: "NORMAL", instructions: "", paper: "" });
type Values = ReturnType<typeof start>;
const orderOf = (v: Values): Order => ({ ...v, pallets: Number(v.pallets) || 0, kg: Number(v.kg) || 0, tempSet: Number(v.tempSet) || 0, rate: Number(v.rate) || 0 });

export function NewShipment() {
  const router = useRouter();
  const { values: v, set, text } = useForm(start());
  const [read, setRead] = useState<{ name: string; fields: string[]; unsure: string[]; problem: string } | null>(null);
  const [book, { isLoading, error }] = api.useBookMutation();
  const { data: customers } = api.useCustomersQuery({ size: 100 });
  const { data: file } = api.useCustomerQuery(v.customerId, { skip: !v.customerId });
  const sites = (file?.sites ?? []).map((s) => ({ value: s.id, label: `${s.name}, ${s.city}` }));
  const calm = useCalm(v, 400);
  const ready = !!calm.fromSite && !!calm.toSite && calm.fromSite !== calm.toSite;
  const { currentData: quote } = api.useQuoteQuery({ ...orderOf(calm), instructions: "", paper: "" }, { skip: !ready });
  const from = file?.sites.find((s) => s.id === v.fromSite);
  const to = file?.sites.find((s) => s.id === v.toSite);
  const is = (field: string) => ({ error: errorOf(error, field), read: !!read?.fields.includes(field), ...(read?.unsure.includes(field) && { hint: "Please check this one" }) });
  const fill = (name: string, fields: { field: string; value: string; sure: boolean }[], paper: string, problem: string) => {
    for (const f of fields) if (f.field in v) set(f.field as keyof Values, (f.field === "cold" ? f.value === "true" : f.value) as never);
    set("paper", paper);
    setRead({ name, fields: fields.map((f) => f.field), unsure: fields.filter((f) => !f.sure).map((f) => f.field), problem });
  };
  const better = quote?.betterFrom ? { day: quote.betterFrom.slice(0, 10), from: quote.betterFrom.slice(11), to: quote.betterTo.slice(11) } : null;
  const { lines, marks, look } = useMemo(() => {
    const points = quote?.line ?? [];
    return { lines: points.length ? [{ id: "way", kind: "done" as const, points }] : [], marks: [...(from ? [{ id: "from", kind: "from" as const, at: from, name: `Pickup in ${from.city}`, text: from.city }] : []), ...(to ? [{ id: "to", kind: "to" as const, at: to, name: `Delivery in ${to.city}`, text: to.city }] : [])], look: points };
  }, [quote, from, to]);
  return (
    <Page crumbs={[{ name: "Shipments", href: "/app/shipments" }, { name: "New" }]} title="New shipment" note="Fill it from a transport order, or by hand.">
      <form
        noValidate
        className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"
        onSubmit={async (e) => {
          e.preventDefault();
          const done = await book(orderOf(v));
          if (!done.data) return document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
          toast.success(`${done.data.id} is booked`);
          router.push(`/app/shipments/${done.data.id}`);
        }}
      >
        <div className="grid min-w-0 content-start gap-4">
          <ReadBox read={read} onRead={fill} />
          <Section icon={UserRound} title="Customer" note="Who pays, and what they call it">
            <PickField label="Customer" value={v.customerId} onChange={(id) => { set("customerId", id); set("fromSite", ""); set("toSite", ""); }} options={(customers?.customers ?? []).map((c) => ({ value: c.id, label: c.name }))} {...is("customerId")} />
            <TextField label="Order number of the customer" placeholder="PO-75996" {...text("po")} {...is("po")} />
          </Section>
          <Section icon={MapPin} title="Pickup and delivery" note={quote?.km ? `${km(quote.km)}, about ${length(quote.minutes)} without traffic` : "Pick a customer first, then the places"} wide>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="grid content-start gap-3">
                <h3 className="text-[0.8125rem] font-medium">Pickup</h3>
                <PickField label="Place" value={v.fromSite} onChange={(x) => set("fromSite", x)} options={sites} {...is("fromSite")} />
                <div className="grid grid-cols-2 gap-x-2 gap-y-3"><TextField className="col-span-2" label="Day" type="date" min={today()} {...text("day")} {...is("day")} /><TextField label="From" type="time" step={900} {...text("pickupFrom")} {...is("pickupFrom")} /><TextField label="Until" type="time" step={900} {...text("pickupTo")} {...is("pickupTo")} /></div>
              </Card>
              <Card className="grid content-start gap-3">
                <h3 className="text-[0.8125rem] font-medium">Delivery</h3>
                <PickField label="Place" value={v.toSite} onChange={(x) => set("toSite", x)} options={sites} {...is("toSite")} />
                <div className="grid grid-cols-2 gap-x-2 gap-y-3"><TextField className="col-span-2" label="Day" type="date" min={v.day} {...text("dropDay")} {...is("dropDay")} /><TextField label="From" type="time" step={900} {...text("dropFrom")} {...is("dropFrom")} /><TextField label="Until" type="time" step={900} {...text("dropTo")} {...is("dropTo")} /></div>
              </Card>
            </div>
            {quote?.warning && (
              <p role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[0.8125rem] text-warn-ink">
                <TriangleAlert className="size-4 shrink-0" aria-hidden /><span className="flex-1">{quote.warning}</span>
                {better && <Button type="button" size="sm" variant="outline" onClick={() => { set("dropDay", better.day); set("dropFrom", better.from); set("dropTo", better.to); }}>Take {better.from} to {better.to}</Button>}
              </p>
            )}
          </Section>
          <Section icon={v.cold ? Snowflake : Boxes} title="Load" note="What is moving, and what it needs">
            <TextField label="Goods" placeholder="Cut roses" {...text("goods")} {...is("goods")} />
            <div className="grid grid-cols-2 gap-3"><TextField label="Pallets" type="number" inputMode="numeric" min={1} max={26} after="of 26" {...text("pallets")} {...is("pallets")} /><TextField label="Weight" type="number" inputMode="numeric" min={1} max={24500} after="kg" {...text("kg")} {...is("kg")} /></div>
            <div className="grid content-start gap-4 rounded-xl bg-sheet p-3.5"><SwitchField label="Has to stay cold" hint="Only drivers and trailers with a fridge can take it." checked={v.cold} onChange={(x) => set("cold", x)} />{v.cold && <TextField label="Temperature" type="number" after="°C" className="max-w-40" {...text("tempSet")} {...is("tempSet")} />}</div>
            <div className="rounded-xl bg-sheet p-3.5"><SwitchField label="High priority" hint="Agents never act alone on it, and it is first in every list." checked={v.priority === "HIGH"} onChange={(x) => set("priority", x ? "HIGH" : "NORMAL")} /></div>
            <AreaField label="Instructions for the driver" className="sm:col-span-2" maxLength={500} {...text("instructions")} {...is("instructions")} />
          </Section>
        </div>
        <div className="min-w-0"><div className="grid gap-4 xl:sticky xl:top-6">
          <Panel title="Price">
            {quote?.suggested ? (
              <>
                <dl className="grid grid-cols-2 gap-4"><Figure label="Our suggestion" value={count(quote.suggested)}>MAD</Figure><Figure label="Usual range" value={<span className="text-xl leading-10">{count(quote.low)} to {count(quote.high)}</span>}>{quote.loads >= 4 ? `from ${plural(quote.loads, "load")} on this way in 60 days` : "from the price per km of this customer"}</Figure></dl>
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => set("rate", String(quote.suggested))}>Take {mad(quote.suggested)}</Button>
              </>
            ) : <p className="-mt-2 text-[0.8125rem] text-soft">Shows up when both places are picked.</p>}
            <TextField label="Agreed price" type="number" inputMode="decimal" after="MAD" className="mt-4" {...text("rate")} {...is("rate")} />
          </Panel>
          <MapView label="Map of the way" lines={lines} marks={marks} look={look} frame={ready ? `${v.fromSite}${v.toSite}${!!quote}` : ""} className="h-64">{lines.length > 0 && <MapKey items={[["done", "Fastest way"]]} />}</MapView>
          {!!quote?.axles.gross && <Panel title="Weight on the axles"><AxleBars axles={quote.axles} /></Panel>}
          {otherError(error, FIELDS) && <p role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-[0.8125rem] text-bad-ink">{messageOf(error)}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="lg" onClick={() => router.back()}>Cancel</Button><SubmitButton busy={isLoading}>Book the shipment</SubmitButton></div>
        </div></div>
      </form>
    </Page>
  );
}

export function Section({ icon: Icon, title, note, wide, children }: { icon: typeof MapPin; title: string; note: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-panel p-4 sm:p-5">
      <header className="mb-4 flex items-center gap-3"><span aria-hidden className="grid size-8 place-items-center rounded-[10px] bg-ink text-sheet"><Icon className="size-4" /></span><div><h2 className="text-[0.9375rem] leading-tight font-medium">{title}</h2><p className="text-xs text-soft">{note}</p></div></header>
      {wide ? children : <div className="grid gap-4 sm:grid-cols-2">{children}</div>}
    </section>
  );
}

function ReadBox({ read, onRead }: { read: { name: string; fields: string[]; unsure: string[]; problem: string } | null; onRead: (name: string, fields: { field: string; value: string; sure: boolean }[], paper: string, problem: string) => void }) {
  const [readOrder, { isLoading }] = api.useReadOrderMutation();
  return (
    <DropBox
      busy={isLoading}
      title={read ? `Filled from ${read.name}` : "Start from a transport order"}
      note={read ? read.problem || `${plural(read.fields.length, "field")} filled${read.unsure.length ? `, please check ${read.unsure.length}` : ""}. They are tinted violet.` : "Drop a PDF here. The text in it is read by rules, on this server."}
      sample={read ? undefined : "/api/papers/sample-order/file"}
      onFile={async (f) => {
        const done = await readOrder(f);
        if (done.data) onRead(f.name, done.data.fields, done.data.paper, done.data.problem);
        else toast.error(messageOf(done.error));
      }}
    />
  );
}
/** A place to drop a PDF. `sample` offers an example to try it with. */
export function DropBox({ title, note, busy, sample, onFile }: { title: string; note: string; busy: boolean; sample?: string; onFile: (f: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [getting, setGetting] = useState(false);
  const wait = busy || getting;
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void onFile(f); }}
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border-2 border-dashed bg-tint p-4 sm:px-5", over ? "border-brand" : "border-tint-line")}
    >
      <Orb className="size-10" live={wait} />
      <div aria-live="polite" className="min-w-52 flex-1"><p className="text-[0.9375rem] font-medium">{wait ? "Reading the document" : title}</p><p className="text-[0.8125rem] text-soft">{note}</p></div>
      <input ref={input} type="file" accept="application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-2">
        {sample && <Button type="button" variant="ghost" disabled={wait} onClick={async () => { setGetting(true); await act({ unwrap: async () => { const r = await fetch(sample); if (!r.ok) throw { status: r.status, message: "The example could not be loaded." }; await onFile(new File([await r.blob()], "example.pdf", { type: "application/pdf" })); } }); setGetting(false); }}>Try an example</Button>}
        <Button type="button" variant="outline" disabled={wait} onClick={() => input.current?.click()}>{wait ? <Loader2 className="animate-spin" /> : <FileUp />}Choose a PDF</Button>
      </div>
    </div>
  );
}
