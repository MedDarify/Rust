"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act } from "@/lib/act";
import { useCan } from "@/lib/hooks";
import { kindName, SOURCES, VISITS } from "@/lib/names";
import { clock, day, dayOf, length, today } from "@/lib/time";
import type { Appointment } from "@/lib/types";
import { api } from "@/store/api";
import { toast } from "sonner";
import { messageOf } from "@/lib/problem";
import { PersonMark, Row, StateTag } from "./bits";
import { MoveDialog } from "./booking";
import { Confirm } from "./confirm";

/** What can happen next to a visit. */
const NEXT: Record<string, { to: string; name: string; done: string }[]> = {
  BOOKED: [{ to: "ARRIVED", name: "Check in", done: "Checked in" }, { to: "NO_SHOW", name: "Did not come", done: "Marked as not come" }],
  ARRIVED: [{ to: "IN_ROOM", name: "Take to a room", done: "In a room" }, { to: "LEFT", name: "Left early", done: "Marked as left" }],
  IN_ROOM: [{ to: "DONE", name: "Finish the visit", done: "Visit finished" }],
};

export function VisitSheet({ visit: v, onClose }: { visit: Appointment | null; onClose: () => void }) {
  return <Sheet open={!!v} onOpenChange={(o) => !o && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-md">{v && <Body v={v} onClose={onClose} />}</SheetContent></Sheet>;
}

function Body({ v, onClose }: { v: Appointment; onClose: () => void }) {
  const can = useCan();
  const router = useRouter();
  const [set, { isLoading }] = api.useSetStatusMutation();
  const [start, starting] = api.useStartVisitMutation();
  const [asks, setAsks] = useState<"move" | "cancel" | null>(null);
  const isToday = dayOf(v.startsAt) === today();
  const steps = can("schedule", "edit") ? (NEXT[v.status] ?? []).filter(() => isToday || v.status !== "BOOKED") : [];
  const wait = v.arrivedAt && v.roomedAt ? length(Date.parse(v.roomedAt) - Date.parse(v.arrivedAt)) : "";
  return (
    <>
      <SheetHeader className="pr-12">
        <div className="flex items-center gap-3"><PersonMark name={v.patientName} className="size-11" /><div className="min-w-0"><SheetTitle className="truncate text-lg">{v.patientName}</SheetTitle><SheetDescription>{v.patientPhone}</SheetDescription></div></div>
      </SheetHeader>
      <div className="grid gap-5 px-4 pb-6">
        <StateTag of={VISITS} value={v.status} />
        <dl>
          <Row label="When">{day(v.startsAt)}, {clock(v.startsAt)}</Row>
          <Row label="What">{kindName(v.kind)}, {v.minutes} min</Row>
          <Row label="Reason">{v.reason}</Row>
          <Row label="With">{v.staffName}</Row>
          <Row label="Clinic">{v.clinicName}{v.room && `, ${v.room}`}</Row>
          {v.arrivedAt && <Row label="Came at">{clock(v.arrivedAt)}</Row>}
          {wait && <Row label="Waited">{wait}</Row>}
          {v.finishedAt && <Row label="Finished at">{clock(v.finishedAt)}</Row>}
          <Row label="Booked by">{SOURCES[v.source] ?? v.source}</Row>
          {v.note && <Row label="Note">{v.note}</Row>}
        </dl>
        <div className="grid gap-2">
          {steps.map((s, i) => <Button key={s.to} size="lg" variant={i ? "outline" : "default"} disabled={isLoading} onClick={async () => { if (await act(set({ id: v.id, status: s.to }), s.done)) onClose(); }}>{s.name}</Button>)}
          {can("clinical", "edit") && ["ARRIVED", "IN_ROOM", "DONE"].includes(v.status) && <Button size="lg" variant={steps.length ? "outline" : "default"} disabled={starting.isLoading} onClick={async () => { const r = await start(v.id); if ("data" in r && r.data) router.push(`/app/clinical/${r.data.id}`); else toast.error(messageOf(r.error)); }}>Open the visit note</Button>}
          {can("schedule", "edit") && v.status === "BOOKED" && <div className="grid grid-cols-2 gap-2"><Button size="lg" variant="outline" onClick={() => setAsks("move")}>Move</Button><Button size="lg" variant="outline" onClick={() => setAsks("cancel")}>Cancel the visit</Button></div>}
          {can("patients") && <Button size="lg" variant="ghost" nativeButton={false} render={<Link href={`/app/patients/${v.patientId}`} />}>Open the patient file</Button>}
        </div>
      </div>
      {asks === "move" && <MoveDialog visit={v} onClose={() => { setAsks(null); onClose(); }} />}
      <Confirm open={asks === "cancel"} onClose={() => setAsks(null)} title="Cancel this visit?" action="Cancel the visit" busy={isLoading} onConfirm={async () => { if (await act(set({ id: v.id, status: "CANCELLED", reason: "The patient cancelled" }), "Cancelled")) onClose(); }}>The time becomes free for somebody else. {v.patientName} is not told by Suture, so give them a call.</Confirm>
    </>
  );
}
