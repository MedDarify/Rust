"use client";

import { Building2, MapPin, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ByAgent } from "@/components/agents/parts";
import { Brand, Card, Panel, Row, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { count, mad, plural, share } from "@/lib/format";
import { useCalm, useTowns } from "@/lib/hooks";
import { messageOf } from "@/lib/problem";
import type { Customer } from "@/lib/types";
import { api } from "@/store/api";
import { Section } from "./new-shipment";

const FIELDS = ["name", "city", "email", "terms", "credit", "ratePerKm", "opens", "closes"];
const start = (c?: Customer) => ({ id: c?.id ?? "", name: c?.name ?? "", industry: c?.industry ?? "", city: c?.city ?? "", website: c?.website ?? "", terms: String(c?.terms ?? 30), credit: String(c?.credit ?? 100000), ratePerKm: String(c?.ratePerKm ?? ""), contact: "", job: "", email: "", phone: "", address: "", opens: "08:00", closes: "18:00", note: c?.note ?? "" });
const ready = (v: ReturnType<typeof start>) => ({ ...v, terms: Number(v.terms) || 0, credit: Number(v.credit) || 0, ratePerKm: Number(v.ratePerKm) || 0 });
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function NewCustomer() {
  const router = useRouter();
  const { values: v, set, text } = useForm(start());
  const [save, { isLoading, error }] = api.useSaveCustomerMutation();
  const towns = useTowns();
  const { data } = api.useCustomersQuery({ size: 200 });
  const name = plain(useCalm(v.name));
  const others = data?.customers ?? [];
  const twin = name.length > 3 ? others.find((c) => plain(c.name).includes(name) || name.includes(plain(c.name))) : undefined;
  const near = v.city ? others.filter((c) => c.city === v.city) : [];
  const same = v.industry ? others.filter((c) => plain(c.industry) === plain(v.industry)) : [];
  const like = (same.length ? same : others).filter((c) => c.delivered > 0);
  const price = like.length ? like.reduce((n, c) => n + c.ratePerKm, 0) / like.length : 0;
  const is = (f: string) => ({ error: errorOf(error, f) });
  return (
    <Page crumbs={[{ name: "Customers", href: "/app/customers" }, { name: "New" }]} title="Add a customer" note="A name and a town are enough to start.">
      <form noValidate className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]" onSubmit={async (e) => {
        e.preventDefault();
        const r = await save(ready(v));
        if (!r.data) return document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
        toast.success(`${r.data.name} is a customer now`);
        router.push(`/app/customers/${r.data.id}`);
      }}>
        <div className="grid min-w-0 content-start gap-4">
          <Section icon={Building2} title="Company" note="Who they are, and how they pay">
            <TextField label="Name" autoFocus {...text("name")} {...is("name")} />
            <TextField label="Branch" placeholder="Drinks" list="branches" {...text("industry")} />
            <datalist id="branches">{[...new Set(others.map((c) => c.industry))].sort((a, b) => a.localeCompare(b)).map((i) => <option key={i} value={i} />)}</datalist>
            <TextField label="Website" placeholder="company.ma" {...text("website")} />
            <TextField label="Pays within" type="number" min={0} max={180} after="days" {...text("terms")} {...is("terms")} />
            <TextField label="Credit limit" type="number" min={0} after="MAD" {...text("credit")} {...is("credit")} />
            <TextField label="Price per km" type="number" step="0.1" min={0} after="MAD" placeholder={price ? price.toFixed(1) : "12.0"} hint={price ? `${same.length ? `Others in ${same[0].industry.toLowerCase()}` : "Our customers"} pay ${price.toFixed(1)} on average` : undefined} {...text("ratePerKm")} {...is("ratePerKm")} />
          </Section>
          <Section icon={UserRound} title="Contact" note="Who gets our messages">
            <TextField label="Name" {...text("contact")} /><TextField label="Job" {...text("job")} />
            <TextField label="Email" type="email" {...text("email")} {...is("email")} /><TextField label="Phone" type="tel" {...text("phone")} />
          </Section>
          <Section icon={MapPin} title="First place" note="Where we load or unload. More can come later.">
            <PickField label="Town" value={v.city} onChange={(x) => set("city", x)} options={towns} {...is("city")} />
            <TextField label="Address" {...text("address")} />
            <TextField label="Opens" type="time" step={900} {...text("opens")} {...is("opens")} /><TextField label="Closes" type="time" step={900} {...text("closes")} {...is("closes")} />
            <AreaField label="Note for everybody" className="sm:col-span-2" {...text("note")} maxLength={500} />
          </Section>
        </div>
        <div className="min-w-0"><div className="grid gap-4 xl:sticky xl:top-6">
          <Panel>
            <div className="flex items-center gap-3.5"><Brand name={v.name || "?"} color="#5b2be0" className="size-14 rounded-2xl text-2xl" /><div className="min-w-0"><p className="truncate text-lg font-medium">{v.name || "New customer"}</p><p className="text-[0.8125rem] text-soft">{[v.industry, v.city].filter(Boolean).join(", ") || "branch and town come here"}</p></div></div>
            <p className="mt-3 flex flex-wrap gap-1.5"><Tag>Pays within {v.terms || 0} days</Tag>{Number(v.credit) > 0 && <Tag className="figure">{mad(Number(v.credit))} limit</Tag>}</p>
          </Panel>
          <Panel tone="agent" title={<ByAgent agent="CUSTOMER">What we know already</ByAgent>}>
            {twin && <p role="status" className="mb-3 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[0.8125rem] text-warn-ink">{twin.name} is already a customer. Is it the same company?</p>}
            <Card className="py-1">
              <dl>
                <Row label={v.city ? `Customers in ${v.city}` : "Customers in this town"}>{v.city ? count(near.length) : "pick a town"}</Row>
                <Row label="Loads there in 30 days">{v.city ? count(near.reduce((n, c) => n + c.delivered, 0)) : "pick a town"}</Row>
                <Row label="On time there">{near.some((c) => c.delivered) ? share(near.reduce((n, c) => n + c.delivered * c.onTime, 0) / near.reduce((n, c) => n + c.delivered, 0)) : "no loads yet"}</Row>
                {same.length > 0 && <Row label="In the same branch">{plural(same.length, "customer")}</Row>}
              </dl>
            </Card>
          </Panel>
          {otherError(error, FIELDS) && <p role="alert" className="rounded-xl bg-bad-soft px-3.5 py-2.5 text-[0.8125rem] text-bad-ink">{messageOf(error)}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="lg" onClick={() => router.back()}>Cancel</Button><SubmitButton busy={isLoading}>Add the customer</SubmitButton></div>
        </div></div>
      </form>
    </Page>
  );
}

export function CustomerDialog({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const { values: v, set, text } = useForm(start(customer));
  const [save, { isLoading, error }] = api.useSaveCustomerMutation();
  const towns = useTowns();
  const is = (f: string) => ({ error: errorOf(error, f) });
  return (
    <FormDialog open wide onClose={onClose} title={`Change ${customer.name}`} submit="Save" busy={isLoading} error={otherError(error, FIELDS)} onSubmit={async () => { if (await act(save(ready(v)), "Saved")) onClose(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" {...text("name")} {...is("name")} /><TextField label="Branch" {...text("industry")} />
        <PickField label="Town" value={v.city} onChange={(x) => set("city", x)} options={towns} {...is("city")} /><TextField label="Website" {...text("website")} />
        <TextField label="Pays within" type="number" min={0} max={180} after="days" {...text("terms")} {...is("terms")} /><TextField label="Credit limit" type="number" min={0} after="MAD" {...text("credit")} {...is("credit")} />
        <TextField label="Price per km" type="number" step="0.1" min={0} after="MAD" {...text("ratePerKm")} {...is("ratePerKm")} />
      </div>
      <AreaField label="Note for everybody" {...text("note")} maxLength={500} />
    </FormDialog>
  );
}
