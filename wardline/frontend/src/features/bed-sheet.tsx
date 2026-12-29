"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Choices, Person, Row, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act } from "@/lib/act";
import { useCan } from "@/lib/hooks";
import { BEDS, STEPS } from "@/lib/names";
import { ago, clock, day } from "@/lib/time";
import type { Bed, DischargeStep, Ward } from "@/lib/types";
import { api } from "@/store/api";
import { PatientPick, type Pick } from "./booking";

export function BedSheet({ ward, bed: b, onClose }: { ward: Ward; bed: Bed; onClose: () => void }) {
  const edit = useCan()("flow", "edit");
  const [set, setting] = api.useSetBedMutation();
  const [first, firsting] = api.useCleanFirstMutation();
  const [plan, planning] = api.usePlanStayMutation();
  const [discharge, discharging] = api.useDischargeMutation();
  const [step, setStep] = useState<"look" | "admit" | "leave" | "stay">("look");
  const { values, text } = useForm({ days: "1" });
  const status = (s: Exclude<Bed["status"], "OCCUPIED">, done: string) => act(set({ id: b.id, status: s }), done);
  const s = b.stay;
  if (step === "admit") return <AdmitDialog bed={b} ward={ward} onClose={() => setStep("look")} />;
  return (
    <>
      <Sheet open={step === "look"} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader className="p-5 pr-12"><SheetTitle className="wide flex items-center gap-2.5 text-xl font-semibold"><span aria-hidden className={`size-3 rounded-full ${BEDS[b.status].dot}`} />Bed {b.label}</SheetTitle><SheetDescription>{ward.name}. {BEDS[b.status].name} since {ago(b.changedAt).replace(" ago", "")}.</SheetDescription></SheetHeader>
          <div className="grid gap-5 px-5 pb-6">
            {s && (
              <>
                <Link href={`/app/patients/${s.patientId}`} className="ring-focus flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm hover:bg-well"><Person name={s.patient} sub={s.mrn} /><ArrowRight className="size-4 shrink-0 text-soft" aria-hidden /></Link>
                <dl><Row label="Reason">{s.reason}</Row><Row label="Admitted">{day(s.admittedAt)}, {clock(s.admittedAt)}</Row><Row label="Leaves about">{day(s.expectedOutAt)}, {clock(s.expectedOutAt)}</Row><Row label="Discharge"><Tag tone={STEPS[s.step].tone}>{STEPS[s.step].name}</Tag></Row></dl>
                {edit && (
                  <div className="grid gap-4">
                    <div><p className="mb-2 text-sm font-medium">Where the discharge stands</p><Choices<DischargeStep> label="Discharge" value={s.step} onChange={(v) => void act(plan({ id: s.id, step: v }), "Saved")} options={(Object.keys(STEPS) as DischargeStep[]).map((v) => ({ value: v, label: STEPS[v].name }))} className="flex-wrap rounded-2xl" /></div>
                    <div className="grid grid-cols-2 gap-2"><Button size="lg" variant="outline" disabled={planning.isLoading} onClick={() => setStep("stay")}>Change the date</Button><Button size="lg" onClick={() => setStep("leave")}>Discharge</Button></div>
                  </div>
                )}
              </>
            )}
            {b.status === "CLEANING" && <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink">{b.cleanFirst ? "First in the cleaning line. " : ""}{b.readyAt ? `Ready about ${clock(b.readyAt)}.` : ""}</p>}
            {edit && !s && (
              <div className="grid gap-2">
                {(b.status === "AVAILABLE" || b.status === "RESERVED") && <Button size="lg" onClick={() => setStep("admit")}>Admit a patient</Button>}
                {b.status === "CLEANING" && <Button size="lg" disabled={setting.isLoading} onClick={() => status("AVAILABLE", `Bed ${b.label} is free`)}>It is clean</Button>}
                {b.status === "CLEANING" && !b.cleanFirst && <Button size="lg" variant="outline" disabled={firsting.isLoading} onClick={() => act(first(b.id), `Bed ${b.label} is cleaned first`)}>Clean this one first</Button>}
                {b.status === "MAINTENANCE" && <Button size="lg" disabled={setting.isLoading} onClick={() => status("CLEANING", `Bed ${b.label} is fixed and goes to cleaning`)}>It is fixed</Button>}
                {b.status === "RESERVED" && <Button size="lg" variant="outline" disabled={setting.isLoading} onClick={() => status("AVAILABLE", `Bed ${b.label} is free`)}>Free it again</Button>}
                {b.status === "AVAILABLE" && <><Button size="lg" variant="outline" disabled={setting.isLoading} onClick={() => status("RESERVED", `Bed ${b.label} is reserved`)}>Reserve it</Button><Button size="lg" variant="outline" disabled={setting.isLoading} onClick={() => status("CLEANING", `Bed ${b.label} goes to cleaning`)}>Send to cleaning</Button></>}
                {b.status !== "MAINTENANCE" && <Button size="lg" variant="ghost" disabled={setting.isLoading} onClick={() => status("MAINTENANCE", `Bed ${b.label} is out of use`)}>Needs a repair</Button>}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      {s && <Confirm open={step === "leave"} onClose={() => setStep("look")} title={`Discharge ${s.patient}?`} action="Discharge" busy={discharging.isLoading} onConfirm={async () => { if (await act(discharge(s.id), `${s.patient} is discharged`)) onClose(); }}>{s.step === "READY" ? "" : `The discharge stands at “${STEPS[s.step].name.toLowerCase()}”. `}Bed {b.label} goes to cleaning.</Confirm>}
      {s && step === "stay" && (
        <FormDialog open onClose={() => setStep("look")} title="Change the date" note={s.patient} submit="Save" busy={planning.isLoading} error={otherError(planning.error, ["days"])} onSubmit={async () => { if ("data" in (await plan({ id: s.id, days: values.days }))) { toast.success("Saved"); setStep("look"); } }}>
          <TextField label="Leaves in about" after="days" inputMode="numeric" hint="0 means today" autoFocus error={errorOf(planning.error, "days")} {...text("days")} />
        </FormDialog>
      )}
    </>
  );
}

function AdmitDialog({ bed, ward, onClose }: { bed: Bed; ward: Ward; onClose: () => void }) {
  const [admit, { isLoading, error }] = api.useAdmitMutation();
  const [patient, setPatient] = useState<Pick | null>(null);
  const { values, text } = useForm({ reason: "", days: "3" });
  return (
    <FormDialog open onClose={onClose} title={`Admit to bed ${bed.label}`} note={ward.name} submit="Admit" busy={isLoading} error={otherError(error, ["patientId", "reason", "days"])} onSubmit={async () => {
      if ("data" in (await admit({ bedId: bed.id, patientId: patient?.id ?? "", ...values }))) {
        toast.success(`${patient?.name} is in bed ${bed.label}`);
        onClose();
      }
    }}>
      <PatientPick value={patient} onChange={setPatient} error={errorOf(error, "patientId")} />
      <TextField label="Reason" error={errorOf(error, "reason")} {...text("reason")} />
      <TextField label="Stays about" after="days" inputMode="numeric" error={errorOf(error, "days")} {...text("days")} />
    </FormDialog>
  );
}
