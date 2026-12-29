"use client";

import { BadgeCheck, Barcode, FileText, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ByAgent } from "@/components/agents/parts";
import { Checks } from "@/components/fleet/parts";
import { Card, Panel, Tag } from "@/components/shared/bits";
import { errorOf, otherError, PickField, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { TruckView } from "@/components/three/truck-view";
import { Button } from "@/components/ui/button";
import { count, share } from "@/lib/format";
import { useCalm, useTowns } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import type { Check } from "@/lib/types";
import { api } from "@/store/api";
import { Section } from "./new-shipment";

const FIELDS = ["vin", "make", "model", "year", "plate", "home", "odometer", "driverId"];
const EXAMPLE = "YS2R4X200N5461330";
export function NewVehicle() {
  const router = useRouter();
  const { values: v, set, text } = useForm({ vin: "", make: "", model: "", year: "", plate: "", cold: false, trailer: "", home: "", odometer: "", driverId: "" });
  const [touched, setTouched] = useState<string[]>([]);
  const vin = useCalm(v.vin.replace(/\s/g, "").toUpperCase(), 250);
  const { currentData: found } = api.useVinQuery(vin, { skip: vin.length !== 17 });
  const [add, { isLoading, error }] = api.useAddVehicleMutation();
  const towns = useTowns();
  const { data: crew } = api.useDriversQuery({});
  const free = (crew?.drivers ?? []).filter((d) => !d.vehicleId && (!v.cold || d.cold));
  // What the number says fills the form, until somebody types something else.
  const own = (f: string) => touched.includes(f);
  const make = own("make") ? v.make : found?.valid ? found.make : v.make;
  const year = own("year") ? v.year : found?.valid && found.year ? String(found.year) : v.year;
  const type = (f: "make" | "year") => (e: { target: { value: string } }) => { setTouched((t) => (t.includes(f) ? t : [...t, f])); set(f, e.target.value); };
  const read = (f: string, value: string) => !!found?.valid && !own(f) && !!value;
  const checks: Check[] = [
    { label: "Vehicle number", state: !v.vin ? "WAIT" : vin.length !== 17 ? "WAIT" : !found ? "WAIT" : found.valid && !found.known ? "OK" : "BAD", note: !v.vin ? "not filled in" : vin.length !== 17 ? `${vin.length} of 17 signs` : !found ? "looking" : found.known ? `already here as ${found.known}` : found.valid ? (found.make ? "17 signs, maker known" : "17 signs") : "please check it" },
    { label: "Built in", state: found?.valid && found.country ? "OK" : "WAIT", note: found?.valid ? found.country || "unknown" : "after the number" },
    { label: "Plate", state: v.plate.trim().length >= 4 ? "OK" : "WAIT", note: v.plate.trim() || "not filled in" },
    { label: "Driver", state: v.driverId ? "OK" : "WAIT", note: v.driverId ? (crew?.drivers.find((d) => d.id === v.driverId)?.name ?? v.driverId) : "can wait" },
  ];
  return (
    <Page crumbs={[{ name: "Vehicles", href: "/app/vehicles" }, { name: "New" }]} title="Add a truck" note="The vehicle number tells us the maker, the country and the year.">
      <form noValidate className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]" onSubmit={async (e) => {
        e.preventDefault();
        const r = await add({ ...v, make, year: Number(year) || 0, odometer: Number(v.odometer) || 0 });
        if (!r.data) return document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
        toast.success(`${r.data.id} is in the fleet`);
        router.push(`/app/vehicles/${r.data.id}`);
      }}>
        <div className="grid min-w-0 content-start gap-4">
          <Section icon={Barcode} title="Vehicle number" note="17 letters and digits, on the registration paper and behind the windscreen" wide>
            <div className="flex flex-wrap items-end gap-3">
              <TextField label="Number" className="min-w-64 flex-1" placeholder={EXAMPLE} maxLength={20} autoComplete="off" spellCheck={false} {...text("vin")} hint={found?.valid ? found.problem || undefined : undefined} error={errorOf(error, "vin") ?? (found && (!found.valid || found.known) ? found.problem : undefined)} />
              {!v.vin && <Button type="button" variant="ghost" className="mb-0.5" onClick={() => set("vin", EXAMPLE)}>Try an example</Button>}
            </div>
            {found?.valid && !found.known && found.make && <p role="status" className="mt-3 flex items-center gap-2 text-[0.8125rem] text-good"><BadgeCheck className="size-4" aria-hidden />{found.make}{found.country && `, from ${found.country}`}{!!found.year && `, model year ${found.year}`}</p>}
          </Section>
          <Section icon={FileText} title="Registration" note="As it stands on the paper">
            <TextField label="Maker" value={make} onChange={type("make")} read={read("make", make)} error={errorOf(error, "make")} />
            <TextField label="Model" placeholder="R 450" {...text("model")} error={errorOf(error, "model")} />
            <TextField label="Year" type="number" inputMode="numeric" value={year} onChange={type("year")} read={read("year", year)} error={errorOf(error, "year")} />
            <TextField label="Plate" placeholder="36913-W-14" {...text("plate")} error={errorOf(error, "plate")} />
            <TextField label="Odometer" type="number" inputMode="numeric" min={0} after="km" {...text("odometer")} error={errorOf(error, "odometer")} />
            <PickField label="Home town" value={v.home} onChange={(x) => set("home", x)} options={towns} error={errorOf(error, "home")} />
          </Section>
          <Section icon={UserRound} title="Trailer and driver" note="What it pulls, and who drives it">
            <Card><SwitchField label="Fridge trailer" hint="It may take cold loads then." checked={v.cold} onChange={(x) => { set("cold", x); if (x && !crew?.drivers.find((d) => d.id === v.driverId)?.cold) set("driverId", ""); }} /></Card>
            <TextField label="Name of the trailer" hint="Leave it empty, and it gets the number of the truck" {...text("trailer")} />
            <PickField label="Driver" value={v.driverId} onChange={(x) => set("driverId", x)} options={[{ value: "", label: "Later" }, ...free.map((d) => ({ value: d.id, label: `${d.name}, ${d.home}` }))]} hint={free.length ? undefined : "Every driver has a truck. You can hand this one over later."} error={errorOf(error, "driverId")} />
          </Section>
        </div>
        <div className="min-w-0"><div className="grid gap-4 xl:sticky xl:top-6">
          <Panel>
            <TruckView label="The new truck" color="#e8e2d4" cold={v.cold} className="h-52" />
            <p className="mt-2 text-lg font-medium">{make || "New truck"} {v.model}</p>
            <p className="mt-2 flex flex-wrap gap-1.5">{year && <Tag className="figure">{year}</Tag>}{v.plate && <Tag className="figure">{v.plate.toUpperCase()}</Tag>}<Tag>{v.cold ? "Fridge trailer" : "Curtain trailer"}</Tag>{!!v.odometer && <Tag className="figure">{count(Number(v.odometer) || 0)} km</Tag>}</p>
          </Panel>
          <Panel tone="agent" title={<ByAgent agent="FLEET">Checks of the Fleet Agent</ByAgent>} action={<span className="figure pt-1 text-xs text-soft">{share(checks.filter((c) => c.state === "OK").length / checks.length)}</span>}><Card className="py-1"><Checks checks={checks} /></Card></Panel>
          {otherError(error, FIELDS) && <p role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-[0.8125rem] text-bad-ink">{messageOf(error)}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="lg" onClick={() => router.back()}>Cancel</Button><SubmitButton busy={isLoading}>Add the truck</SubmitButton></div>
        </div></div>
      </form>
    </Page>
  );
}
