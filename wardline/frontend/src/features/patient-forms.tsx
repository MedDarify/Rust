"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { SEXES } from "@/lib/names";
import type { Contact, PatientInput, PatientPage, Sex } from "@/lib/types";
import { api } from "@/store/api";

const FIELDS = ["name", "birthDate", "sex", "phone", "email", "address", "language", "payer", "memberId", "allergies", "doctorId"];
const listOf = (text: string) => text.split(",").map((t) => t.trim()).filter(Boolean);

/** Adds a patient, or changes one when `patient` is given. The hidden contact fields need to be opened first. */
export function PatientDialog({ patient, contact, onClose, onDone }: { patient?: PatientPage["patient"]; contact?: Contact; onClose: () => void; onDone?: (id: string) => void }) {
  const { data: lists } = api.useListsQuery();
  const [add, adding] = api.useAddPatientMutation();
  const [update, updating] = api.useUpdatePatientMutation();
  const { isLoading, error } = patient ? updating : adding;
  const { values, text, set } = useForm({ name: patient?.name ?? "", birthDate: contact?.birthDate ?? "", sex: (patient?.sex ?? "") as Sex, phone: contact?.phone ?? "", email: contact?.email ?? "", address: contact?.address ?? "", language: patient?.language ?? "English", payer: patient?.payer ?? "", memberId: contact?.memberId ?? "", allergies: patient?.allergies?.join(", ") ?? "", doctorId: patient?.doctor?.id ?? "" });
  const full = !patient || !!contact;
  const err = (f: string) => errorOf(error, f);
  async function save() {
    const { allergies, doctorId, birthDate, phone, email, address, memberId, ...rest } = values;
    const shared = { ...rest, doctorId: doctorId || null };
    const hidden = { birthDate, phone, email, address, memberId };
    if (!patient) {
      const made = await add({ ...shared, ...hidden, allergies: listOf(allergies) } satisfies PatientInput);
      if ("data" in made && made.data) {
        toast.success(`Added ${values.name}`);
        onClose();
        onDone?.(made.data.id);
      }
      return;
    }
    const done = await update({ id: patient.id, ...shared, ...(contact && hidden), ...(patient.allergies && { allergies: listOf(allergies) }) });
    if ("data" in done) {
      toast.success("Saved");
      onClose();
    }
  }
  return (
    <FormDialog open wide onClose={onClose} title={patient ? `Change ${patient.name}` : "Add a patient"} note={full ? undefined : "Birth date, phone and address are hidden. Use “Show contact details” first to change them."} submit={patient ? "Save changes" : "Add patient"} busy={isLoading} error={otherError(error, FIELDS)} onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoFocus error={err("name")} {...text("name")} />
        <PickField label="Sex" value={values.sex} onChange={(v) => set("sex", v as Sex)} options={Object.entries(SEXES).map(([value, label]) => ({ value, label }))} error={err("sex")} />
        {full && <><TextField label="Birth date" type="date" error={err("birthDate")} {...text("birthDate")} />
        <TextField label="Phone" type="tel" error={err("phone")} {...text("phone")} />
        <TextField label="Email" type="email" error={err("email")} {...text("email")} />
        <TextField label="Address" error={err("address")} {...text("address")} /></>}
        <TextField label="Language" error={err("language")} {...text("language")} />
        <PickField label="Doctor" value={values.doctorId} onChange={(v) => set("doctorId", v)} options={(lists?.doctors ?? []).map((d) => ({ value: d.id, label: d.name }))} error={err("doctorId")} />
        <PickField label="Payer" value={values.payer} onChange={(v) => set("payer", v)} options={(lists?.payers ?? []).map((p) => ({ value: p, label: p }))} error={err("payer")} />
        {full && <TextField label="Member number" error={err("memberId")} {...text("memberId")} />}
        {(!patient || patient.allergies) && <TextField className="sm:col-span-2" label="Allergies" hint="Separate them with commas. Leave it empty if there are none." error={err("allergies")} {...text("allergies")} />}
      </div>
    </FormDialog>
  );
}

const REASONS = ["Call the patient back", "Send a letter", "Check the insurance"];
export function RevealDialog({ id, name, onClose, onShow }: { id: string; name: string; onClose: () => void; onShow: (c: Contact) => void }) {
  const [reveal, { isLoading, error }] = api.useRevealMutation();
  const [reason, setReason] = useState("");
  return (
    <FormDialog open onClose={onClose} title="Show contact details" note={`Your name, the time and the reason go into the log of ${name}.`} submit="Show them" busy={isLoading} error={otherError(error, ["reason"])} onSubmit={async () => {
      const r = await reveal({ id, reason });
      if ("data" in r && r.data) {
        onShow(r.data);
        onClose();
      }
    }}>
      <TextField label="Why do you need them?" autoFocus list="reveal-reasons" value={reason} onChange={(e) => setReason(e.target.value)} error={errorOf(error, "reason")} />
      <datalist id="reveal-reasons">{REASONS.map((r) => <option key={r} value={r} />)}</datalist>
    </FormDialog>
  );
}

export function VitalsDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddVitalsMutation();
  const { values, text } = useForm({ systolic: "", diastolic: "", pulse: "", oxygen: "", temp: "", weight: "" });
  // The server counts tenths, people write 36.8.
  const tenth = (t: string) => (t.trim() ? Math.round(Number(t.replace(",", ".")) * 10) : NaN);
  const num = (t: string) => (t.trim() ? Number(t) : NaN);
  const fields = ["systolic", "diastolic", "pulse", "oxygen", "tempTenth", "weightTenth"];
  const tidy = (f: string) => errorOf(error, f) && (f.endsWith("Tenth") ? "That number does not look right." : errorOf(error, f));
  const field = { inputMode: "decimal" as const };
  return (
    <FormDialog open onClose={onClose} title="Record vitals" submit="Save vitals" busy={isLoading} error={otherError(error, fields)} onSubmit={async () => {
      const r = await add({ id, systolic: num(values.systolic), diastolic: num(values.diastolic), pulse: num(values.pulse), oxygen: num(values.oxygen), tempTenth: tenth(values.temp), weightTenth: tenth(values.weight) });
      if ("data" in r) {
        toast.success("Vitals saved");
        onClose();
      }
    }}>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Pressure, upper" after="mmHg" autoFocus {...field} error={tidy("systolic")} {...text("systolic")} />
        <TextField label="Pressure, lower" after="mmHg" {...field} error={tidy("diastolic")} {...text("diastolic")} />
        <TextField label="Pulse" after="/min" {...field} error={tidy("pulse")} {...text("pulse")} />
        <TextField label="Oxygen" after="%" {...field} error={tidy("oxygen")} {...text("oxygen")} />
        <TextField label="Temperature" after="°C" {...field} error={tidy("tempTenth")} {...text("temp")} />
        <TextField label="Weight" after="kg" {...field} error={tidy("weightTenth")} {...text("weight")} />
      </div>
    </FormDialog>
  );
}

export function NoteDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddNoteMutation();
  const [body, setBody] = useState("");
  return (
    <FormDialog open onClose={onClose} title="Write a note" note="It is signed with your name and can’t be changed later." submit="Save note" busy={isLoading} error={otherError(error, ["body"])} onSubmit={async () => {
      if ("data" in (await add({ id, body }))) {
        toast.success("Note saved");
        onClose();
      }
    }}>
      <AreaField label="Note" autoFocus rows={7} value={body} onChange={(e) => setBody(e.target.value)} error={errorOf(error, "body")} />
    </FormDialog>
  );
}

export function MedicationDialog({ id, allergies, onClose }: { id: string; allergies: string[]; onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddMedicationMutation();
  const { values, text } = useForm({ name: "", dose: "", schedule: "" });
  return (
    <FormDialog open onClose={onClose} title="Add a medication" submit="Add medication" busy={isLoading} error={otherError(error, ["name", "dose", "schedule"])} onSubmit={async () => {
      if ("data" in (await add({ id, ...values }))) {
        toast.success(`Added ${values.name}`);
        onClose();
      }
    }}>
      {allergies.length > 0 && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">Known allergies: {allergies.join(", ")}</p>}
      <TextField label="Name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Dose" placeholder="10 mg" error={errorOf(error, "dose")} {...text("dose")} />
      <TextField label="How often" placeholder="Once a day" error={errorOf(error, "schedule")} {...text("schedule")} />
    </FormDialog>
  );
}
