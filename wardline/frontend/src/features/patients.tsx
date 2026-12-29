"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Choices, Empty, Load, PageHead, Pager, Person, SearchField, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { useCalm, useCan, useParam } from "@/lib/hooks";
import { VISITS } from "@/lib/names";
import { clock, dayTitle, dayOf, shortDate } from "@/lib/time";
import type { PatientRow, PatientShow } from "@/lib/types";
import { api } from "@/store/api";
import { PatientDialog } from "./patient-forms";

const SHOWS = ["all", "today", "inside", "admitted"] as const;

export function PatientsPage() {
  const [show, setShow] = useParam<PatientShow>("show", "all", SHOWS);
  const [q, setQ] = useState("");
  const calm = useCalm(q.trim());
  // Another filter starts at the first page again.
  const filter = `${show}|${calm}`;
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const list = api.usePatientsQuery({ q: calm, show, page });
  const { data: counts } = api.usePatientCountsQuery();
  const [adding, setAdding] = useState(false);
  const can = useCan();
  const router = useRouter();
  const now = (p: PatientRow) => p.bed ? <Tag tone="info">Bed {p.bed}</Tag> : p.todayStatus ? <Tag tone={VISITS[p.todayStatus].tone}>{VISITS[p.todayStatus].name}{p.todayAt && ["BOOKED", "CONFIRMED"].includes(p.todayStatus) ? `, ${clock(p.todayAt)}` : ""}</Tag> : <span className="text-soft">Not here today</span>;
  return (
    <>
      <PageHead title="Patients" note="Open a patient to see visits, vitals, results and the care team.">
        {can("patients", "edit") && <Button size="lg" onClick={() => setAdding(true)}><UserPlus />Add a patient</Button>}
      </PageHead>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Choices label="Which patients" value={show} onChange={setShow} options={[{ value: "all", label: "All", count: counts?.all }, { value: "today", label: "Today", count: counts?.today }, { value: "inside", label: "In the building", count: counts?.inside }, { value: "admitted", label: "In a bed", count: counts?.admitted }]} />
        <SearchField label="Name or MRN" value={q} onChange={setQ} className="w-full sm:w-72" />
      </div>
      <Load q={list}>
        {(d) => d.patients.length ? (
          <>
            <ListTable
              label="Patients"
              rows={d.patients}
              href={(p) => `/app/patients/${p.id}`}
              small={(p) => <span className="flex flex-wrap items-center gap-2">{p.age} years, {p.payer}</span>}
              columns={[
                { name: "Patient", cell: (p) => <Person name={p.name} sub={p.mrn} /> },
                { name: "Age", from: "md", cell: (p) => <span className="figure">{p.age}</span> },
                { name: "Doctor", from: "lg", cell: (p) => p.doctor ?? <span className="text-soft">None yet</span> },
                { name: "Payer", from: "xl", cell: (p) => p.payer },
                { name: "Last visit", from: "lg", cell: (p) => (p.lastAt ? shortDate(p.lastAt) : <span className="text-soft">Never</span>) },
                { name: "Next visit", from: "md", cell: (p) => p.nextAt ? <span><span className="block">{dayTitle(dayOf(p.nextAt))}, {clock(p.nextAt)}</span><span className="text-xs text-soft">{p.nextKind}</span></span> : <span className="text-soft">None booked</span> },
                { name: "Now", right: true, cell: now },
              ]}
            />
            <Pager page={d.page} pages={d.pages} onChange={(n) => setAt({ filter, page: n })} />
          </>
        ) : <Empty title={calm ? `Nobody matches “${calm}”` : "Nobody here"} className="bg-sheet">{calm ? "Try the last name or the number after MRN." : show === "all" ? "Add the first patient to start." : "Pick another group above."}</Empty>}
      </Load>
      {adding && <PatientDialog onClose={() => setAdding(false)} onDone={(id) => router.push(`/app/patients/${id}`)} />}
    </>
  );
}
