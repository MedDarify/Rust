"use client";

import { IdCard, Truck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ByAgent } from "@/components/agents/parts";
import { Checks } from "@/components/fleet/parts";
import { Card, Panel, PersonMark, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useTowns } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import { addDays, plainDay, today } from "@/lib/time";
import type { Check, Driver } from "@/lib/types";
import { api } from "@/store/api";
import { DropBox, Section } from "./new-shipment";

const FIELDS = ["name", "phone", "email", "home", "licence", "licenceUntil", "medicalUntil", "vehicleId", "driverId"];
const start = (d?: Driver) => ({ id: d?.id ?? "", name: d?.name ?? "", phone: d?.phone ?? "", email: d?.email ?? "", home: d?.home ?? "", licence: d?.licence ?? "", licenceUntil: d?.licenceUntil.slice(0, 10) ?? "", medicalUntil: d?.medicalUntil.slice(0, 10) ?? "", cold: d?.cold ?? false, hazard: d?.hazard ?? false, vehicleId: d?.vehicleId ?? "", note: d?.note ?? "" });
type Values = ReturnType<typeof start>;

function until(label: string, value: string): Check {
  if (!value) return { label, state: "WAIT", note: "not filled in" };
  const say = plainDay(value, { day: "numeric", month: "short", year: "numeric" });
  return value < today() ? { label, state: "BAD", note: `ran out ${say}` } : value < addDays(today(), 60) ? { label, state: "WARN", note: `only until ${say}` } : { label, state: "OK", note: `until ${say}` };
}
const digits = (s: string) => s.replace(/\D/g, "").length;

export function NewDriver() {
  const router = useRouter();
  const { values: v, set, text } = useForm(start());
  const [read, setRead] = useState<{ name: string; fields: string[]; unsure: string[]; problem: string } | null>(null);
  const [save, { isLoading, error }] = api.useSaveDriverMutation();
  const [readLicence, reading] = api.useReadLicenceMutation();
  const towns = useTowns();
  const { data: cars } = api.useVehiclesQuery({ state: "FREE" });
  const free = (cars?.vehicles ?? []).filter((c) => !c.driverId && (!c.cold || v.cold));
  const is = (f: string) => ({ error: errorOf(error, f), read: !!read?.fields.includes(f), ...(read?.unsure.includes(f) && { hint: "Please check this one" }) });
  const checks: Check[] = [
    { label: "Name", state: v.name.trim().includes(" ") ? "OK" : "WAIT", note: v.name.trim() ? (v.name.trim().includes(" ") ? "first and last" : "last name is missing") : "not filled in" },
    { label: "Phone", state: digits(v.phone) >= 8 ? "OK" : "WAIT", note: digits(v.phone) >= 8 ? "can be called" : "not filled in" },
    until("Driving licence", v.licenceUntil),
    until("Medical check", v.medicalUntil),
    { label: "Truck", state: v.vehicleId ? "OK" : "WAIT", note: v.vehicleId || "can wait" },
  ];
  return (
    <Page crumbs={[{ name: "Drivers", href: "/app/drivers" }, { name: "New" }]} title="Add a driver" note="Fill it from the licence, or by hand.">
      <form noValidate className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]" onSubmit={async (e) => {
        e.preventDefault();
        const r = await save(v);
        if (!r.data) return document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
        toast.success(`${r.data.name} is in the team`);
        router.push(`/app/drivers/${r.data.id}`);
      }}>
        <div className="grid min-w-0 content-start gap-4">
          <DropBox
            busy={reading.isLoading}
            title={read ? `Filled from ${read.name}` : "Start from the driving licence"}
            note={read ? read.problem || `${plural(read.fields.length, "field")} filled${read.unsure.length ? `, please check ${read.unsure.length}` : ""}. They are tinted violet.` : "Drop a PDF here. The text in it is read by rules, on this server."}
            sample={read ? undefined : "/api/papers/sample-licence/file"}
            onFile={async (f) => {
              const r = await readLicence(f);
              if (!r.data) return void toast.error(messageOf(r.error));
              for (const x of r.data.fields) if (x.field in v) set(x.field as keyof Values, (x.field === "home" ? (towns.find((t) => plain(t.value) === plain(x.value))?.value ?? "") : x.value) as never);
              setRead({ name: f.name, fields: r.data.fields.map((x) => x.field), unsure: r.data.fields.filter((x) => !x.sure).map((x) => x.field), problem: r.data.problem });
            }}
          />
          <Section icon={UserRound} title="Person and contact" note="How dispatch reaches the driver">
            <TextField label="Full name" {...text("name")} {...is("name")} />
            <TextField label="Phone" type="tel" placeholder="+212 6 12 34 56 78" {...text("phone")} {...is("phone")} />
            <TextField label="Email" type="email" {...text("email")} {...is("email")} />
            <PickField label="Home town" value={v.home} onChange={(x) => set("home", x)} options={towns} {...is("home")} />
          </Section>
          <Section icon={IdCard} title="Licence and medical check" note="Nobody drives when one of them ran out">
            <TextField label="Licence number" className="sm:col-span-2" {...text("licence")} {...is("licence")} />
            <TextField label="Licence valid until" type="date" {...text("licenceUntil")} {...is("licenceUntil")} />
            <TextField label="Medical check until" type="date" {...text("medicalUntil")} {...is("medicalUntil")} />
          </Section>
          <Section icon={Truck} title="Work" note="What the driver may do, and with which truck">
            <Card><SwitchField label="Fridge trailers" hint="Trained to watch the cold chain." checked={v.cold} onChange={(x) => { set("cold", x); if (!x && cars?.vehicles.find((c) => c.id === v.vehicleId)?.cold) set("vehicleId", ""); }} /></Card>
            <Card><SwitchField label="Dangerous goods" hint="Has the certificate for it." checked={v.hazard} onChange={(x) => set("hazard", x)} /></Card>
            <PickField label="Truck" value={v.vehicleId} onChange={(x) => set("vehicleId", x)} options={[{ value: "", label: "Later" }, ...free.map((c) => ({ value: c.id, label: `${c.id}, ${c.make} ${c.model} in ${c.home}` }))]} hint={free.length ? `${plural(free.length, "truck")} without a driver` : "Every fitting truck has a driver. You can hand one over later."} error={errorOf(error, "vehicleId", "driverId")} />
            <AreaField label="Note" {...text("note")} maxLength={300} />
          </Section>
        </div>
        <div className="min-w-0"><div className="grid gap-4 xl:sticky xl:top-6">
          <Panel>
            <div className="flex items-center gap-3.5"><PersonMark name={v.name || "New Driver"} className="size-14 text-lg" /><div className="min-w-0"><p className="truncate text-lg font-medium">{v.name || "New driver"}</p><p className="text-[0.8125rem] text-soft">{v.home || "no home town yet"}</p></div></div>
            <p className="mt-3 flex flex-wrap gap-1.5">{v.cold && <Tag>Fridge trailers</Tag>}{v.hazard && <Tag>Dangerous goods</Tag>}{v.vehicleId && <Tag>{v.vehicleId}</Tag>}</p>
          </Panel>
          <Panel tone="agent" title={<ByAgent agent="FLEET">Checks of the Fleet Agent</ByAgent>} action={<span className="figure pt-1 text-xs text-soft">{checks.filter((c) => c.state === "OK").length} of {checks.length}</span>}><Card className="py-1"><Checks checks={checks} /></Card></Panel>
          {otherError(error, FIELDS) && <p role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-[0.8125rem] text-bad-ink">{messageOf(error)}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="lg" onClick={() => router.back()}>Cancel</Button><SubmitButton busy={isLoading}>Add the driver</SubmitButton></div>
        </div></div>
      </form>
    </Page>
  );
}
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function DriverDialog({ driver, onClose }: { driver: Driver; onClose: () => void }) {
  const { values: v, set, text } = useForm(start(driver));
  const [save, { isLoading, error }] = api.useSaveDriverMutation();
  const is = (f: string) => ({ error: errorOf(error, f) });
  const towns = useTowns();
  return (
    <FormDialog open wide onClose={onClose} title={`Change ${driver.name}`} submit="Save" busy={isLoading} error={otherError(error, FIELDS)} onSubmit={async () => { if (await act(save(v), "Saved")) onClose(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" {...text("name")} {...is("name")} />
        <TextField label="Phone" type="tel" {...text("phone")} {...is("phone")} />
        <TextField label="Email" type="email" {...text("email")} {...is("email")} />
        <PickField label="Home town" value={v.home} onChange={(x) => set("home", x)} options={towns} {...is("home")} />
        <TextField label="Licence number" className="sm:col-span-2" {...text("licence")} {...is("licence")} />
        <TextField label="Licence valid until" type="date" {...text("licenceUntil")} {...is("licenceUntil")} />
        <TextField label="Medical check until" type="date" {...text("medicalUntil")} {...is("medicalUntil")} />
        <SwitchField label="Fridge trailers" checked={v.cold} onChange={(x) => set("cold", x)} />
        <SwitchField label="Dangerous goods" checked={v.hazard} onChange={(x) => set("hazard", x)} />
      </div>
      <AreaField label="Note" {...text("note")} maxLength={300} />
    </FormDialog>
  );
}
