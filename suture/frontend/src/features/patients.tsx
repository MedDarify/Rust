"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Choices, Empty, Filter, Load, Pager, Person, SearchField, StateTag } from "@/components/shared/bits";
import { ClinicFilter, useClinics } from "@/components/shared/clinic";
import { errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { count, plural } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { payerName, PATIENTS, PAYERS, picks } from "@/lib/names";
import { age, dayFull, dayShort } from "@/lib/time";
import type { Patient } from "@/lib/types";
import { api } from "@/store/api";

export function Patients() {
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "");
  const [clinic, setClinic] = useParam("clinic", "");
  const [payer, setPayer] = useParam("payer", "");
  const [adding, setAdding] = useState(false);
  const can = useCan();
  const { nameOf } = useClinics();
  const filter = [calm, state, clinic, payer].join("|");
  // A new filter starts on the first page again.
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const q = api.usePatientsQuery({ q: calm, state, clinic, payer, page });
  const all = q.data;
  return (
    <Section part="Patients" title={all ? (all.overdue ? `${plural(all.overdue, "patient is", "patients are")} overdue for a visit` : "Every patient has a next step") : "Patients"} note={all && `${count(all.active)} patients were seen in the last year.`} action={can("patients", "edit") && <Button size="lg" onClick={() => setAdding(true)}><UserPlus />Add a patient</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Choices label="State" value={state} onChange={setState} options={[{ value: "", label: "All" }, { value: "NEW", label: "New" }, { value: "OVERDUE", label: "Overdue", count: all?.overdue }, { value: "QUIET", label: "Quiet" }]} />
        <SearchField label="Name, record or phone" value={typed} onChange={setTyped} className="min-w-52 flex-1 sm:max-w-xs" />
        <ClinicFilter value={clinic} onChange={setClinic} />
        <Filter label="Payer" value={payer} onChange={setPayer} options={picks(PAYERS)} all="All payers" />
      </div>
      <Load q={q}>
        {(d) => d.rows.length ? (
          <>
            <ListTable
              label="Patients"
              rows={d.rows}
              href={(p) => `/app/patients/${p.id}`}
              small={(p) => <>{nameOf(p.clinicId)}, {payerName(p.payer)}</>}
              columns={[
                { name: "Patient", cell: (p) => <Person name={p.name} sub={`${p.recordNo}, ${age(p.born)} years`} /> },
                { name: "Clinic", from: "md", cell: (p) => nameOf(p.clinicId) },
                { name: "Payer", from: "md", cell: (p) => payerName(p.payer) },
                { name: "Phone", from: "xl", cell: (p) => <span className="figure">{p.phone}</span> },
                { name: "Last visit", from: "lg", cell: (p) => (p.lastVisit ? dayFull(p.lastVisit) : "Never") },
                { name: "Next step", from: "lg", cell: (p) => (p.followUp ? `Should come by ${dayShort(p.followUp)}` : <span className="text-soft">None</span>) },
                { name: "State", right: true, cell: (p) => <StateTag of={PATIENTS} value={p.state} /> },
              ]}
            />
            <Pager page={page} pages={d.pages} onChange={(p) => setAt({ filter, page: p })} />
          </>
        ) : <Empty title="No patient fits">Try another name, or take a filter off.</Empty>}
      </Load>
      {adding && <PatientForm onClose={() => setAdding(false)} />}
    </Section>
  );
}

const FIELDS = ["name", "born", "sex", "phone", "email", "payer", "memberNo", "clinic"];
export function PatientForm({ patient, onClose }: { patient?: Patient; onClose: () => void }) {
  const { options } = useClinics();
  const router = useRouter();
  const [save, { isLoading, error }] = api.useSavePatientMutation();
  const { values, text, set } = useForm({ name: patient?.name ?? "", born: patient?.born ?? "", sex: patient?.sex ?? "", phone: patient?.phone ?? "", email: patient?.email ?? "", payer: patient?.payer ?? "", memberNo: patient?.memberNo ?? "", clinicId: patient?.clinicId ?? options[0]?.value ?? "" });
  return (
    <FormDialog open wide onClose={onClose} title={patient ? "Change the details" : "Add a patient"} submit={patient ? "Save" : "Add the patient"} busy={isLoading} error={otherError(error, FIELDS)} onSubmit={async () => {
      const done = await save({ ...values, id: patient?.id });
      if (!("data" in done) || !done.data) return;
      onClose();
      if (!patient) router.push(`/app/patients/${done.data.id}`);
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoFocus className="sm:col-span-2" error={errorOf(error, "name")} {...text("name")} />
        <TextField label="Day of birth" type="date" error={errorOf(error, "born")} {...text("born")} />
        <PickField label="Sex" value={values.sex} onChange={(v) => set("sex", v)} error={errorOf(error, "sex")} options={["Female", "Male", "Other"].map((v) => ({ value: v, label: v }))} />
        <TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} />
        <TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} />
        <PickField label="Who pays" value={values.payer} onChange={(v) => set("payer", v)} error={errorOf(error, "payer")} options={picks(PAYERS)} />
        <TextField label="Member number" hint="On the card of the payer" error={errorOf(error, "memberNo")} {...text("memberNo")} />
        <PickField label="Clinic" value={values.clinicId} onChange={(v) => set("clinicId", v)} error={errorOf(error, "clinic")} options={options} />
      </div>
    </FormDialog>
  );
}
