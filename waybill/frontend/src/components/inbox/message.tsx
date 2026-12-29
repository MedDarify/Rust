"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Choices } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { api } from "@/store/api";

export type To = { kind: "CUSTOMER" | "DRIVER"; customerId?: string; driverId?: string; name: string; company: string; shipment?: string; subject?: string };
/** A first message to somebody. It opens a thread in the inbox. */
export function MessageDialog({ to, onClose }: { to: To; onClose: () => void }) {
  const router = useRouter();
  const { values, text } = useForm({ subject: to.subject ?? "", text: "" });
  const [send, { isLoading, error }] = api.useSendMutation();
  return (
    <FormDialog open onClose={onClose} title={`Message to ${to.name}`} note={to.kind === "DRIVER" ? "The driver reads it at the next stop." : to.company} submit="Send message" busy={isLoading} error={otherError(error, ["subject", "text"])} onSubmit={async () => {
      const r = await send({ kind: to.kind, customerId: to.customerId ?? "", driverId: to.driverId ?? "", name: to.name, company: to.company, shipment: to.shipment ?? "", ...values, subject: values.subject || (to.shipment ? `About ${to.shipment}` : "A message") });
      if (!r.data) return;
      onClose();
      toast.success("Message sent", { action: { label: "Open", onClick: () => router.push(`/app/inbox?t=${r.data.id}`) } });
    }}>
      <TextField label="What is it about?" {...text("subject")} maxLength={120} error={errorOf(error, "subject")} />
      <AreaField label="Message" autoFocus rows={5} {...text("text")} maxLength={2000} error={errorOf(error, "text")} />
    </FormDialog>
  );
}

const KINDS = [{ value: "CUSTOMER", label: "A customer" }, { value: "DRIVER", label: "A driver" }] as const;
/** The same from the inbox, where the person still has to be picked. */
export function NewMessage({ onClose, onSent }: { onClose: () => void; onSent: (thread: string) => void }) {
  const { values: v, set, text } = useForm({ kind: "CUSTOMER" as "CUSTOMER" | "DRIVER", who: "", shipment: "", subject: "", text: "" });
  const { data: customers } = api.useCustomersQuery({ size: 200 });
  const { data: drivers } = api.useDriversQuery({});
  const [send, { isLoading, error }] = api.useSendMutation();
  const people = v.kind === "CUSTOMER" ? (customers?.customers ?? []).map((c) => ({ value: c.id, label: c.contact ? `${c.contact}, ${c.name}` : c.name })) : (drivers?.drivers ?? []).map((d) => ({ value: d.id, label: `${d.name}, ${d.id}` }));
  const [missing, setMissing] = useState(false);
  return (
    <FormDialog open wide onClose={onClose} title="New message" submit="Send message" busy={isLoading} error={otherError(error, ["name", "shipment", "subject", "text"])} onSubmit={async () => {
      const c = v.kind === "CUSTOMER" ? customers?.customers.find((x) => x.id === v.who) : undefined;
      const d = v.kind === "DRIVER" ? drivers?.drivers.find((x) => x.id === v.who) : undefined;
      if (!c && !d) return setMissing(true);
      const shipment = v.shipment.trim().toUpperCase();
      const r = await send({ kind: v.kind, customerId: c?.id ?? "", driverId: d?.id ?? "", name: c ? c.contact || c.name : d!.name, company: c ? c.name : "Driver", shipment, subject: v.subject.trim() || (shipment ? `About ${shipment}` : "A message"), text: v.text });
      if (!r.data) return;
      onClose();
      toast.success("Message sent");
      onSent(r.data.id);
    }}>
      <Choices label="Who is it for?" value={v.kind} onChange={(k) => { set("kind", k); set("who", ""); }} options={[...KINDS]} />
      <PickField label={v.kind === "CUSTOMER" ? "Customer" : "Driver"} value={v.who} onChange={(x) => { set("who", x); setMissing(false); }} options={people} error={missing ? "Pick somebody first." : errorOf(error, "name")} />
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]"><TextField label="What is it about?" {...text("subject")} maxLength={120} error={errorOf(error, "subject")} /><TextField label="Shipment" placeholder="WB-46475" {...text("shipment")} error={errorOf(error, "shipment")} /></div>
      <AreaField label="Message" rows={6} {...text("text")} maxLength={4000} error={errorOf(error, "text")} />
    </FormDialog>
  );
}
