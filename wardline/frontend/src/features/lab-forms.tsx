"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Choices } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField } from "@/components/shared/form";
import type { Priority } from "@/lib/types";
import { api } from "@/store/api";
import { type Pick, PatientPick } from "./booking";

export function LabDialog({ patient: given, doctorId: start, onClose }: { patient?: Pick; doctorId?: string; onClose: () => void }) {
  const { data: lists } = api.useListsQuery();
  const [order, { isLoading, error }] = api.useOrderLabMutation();
  const [patient, setPatient] = useState<Pick | null>(given ?? null);
  const [doctorId, setDoctor] = useState(start ?? "");
  const [test, setTest] = useState("");
  const [priority, setPriority] = useState<Priority>("ROUTINE");
  return (
    <FormDialog open onClose={onClose} title={given ? `Order a test for ${given.name}` : "Order a test"} submit="Order it" busy={isLoading} error={otherError(error, ["patientId", "doctorId", "test"])} onSubmit={async () => {
      if ("data" in (await order({ patientId: patient?.id ?? "", doctorId, test, priority }))) {
        toast.success(`Ordered ${test}`);
        onClose();
      }
    }}>
      {!given && <PatientPick value={patient} onChange={setPatient} error={errorOf(error, "patientId")} />}
      <PickField label="Test" value={test} onChange={setTest} options={(lists?.labTests ?? []).map((t) => ({ value: t.name, label: `${t.name}, ${t.sample.toLowerCase()}, about ${t.hours} h` }))} error={errorOf(error, "test")} />
      <PickField label="Ordered by" value={doctorId} onChange={setDoctor} options={(lists?.doctors ?? []).map((d) => ({ value: d.id, label: d.name }))} error={errorOf(error, "doctorId")} />
      <Choices label="Priority" value={priority} onChange={setPriority} options={[{ value: "ROUTINE", label: "Routine" }, { value: "URGENT", label: "Urgent" }]} />
    </FormDialog>
  );
}
