"use client";

import { ArrowRight, CalendarClock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Person, Row, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act } from "@/lib/act";
import { useCan } from "@/lib/hooks";
import { VISITS } from "@/lib/names";
import { clock, day, minuteText } from "@/lib/time";
import type { Visit, VisitStatus } from "@/lib/types";
import { api } from "@/store/api";
import { BookingDialog } from "./booking";

const BACK: Partial<Record<VisitStatus, VisitStatus[]>> = { CHECKED_IN: ["CONFIRMED"], IN_VISIT: ["CHECKED_IN"], DIAGNOSTICS: ["IN_VISIT"], CHECKOUT: ["IN_VISIT"] };
/** Steps that take something back or end the visit without a doctor are not the main button. */
const quiet = (from: VisitStatus, to: VisitStatus) => to === "CANCELLED" || to === "NO_SHOW" || BACK[from]?.includes(to);

export function VisitSheet({ visit: v, onClose }: { visit: Visit; onClose: () => void }) {
  const can = useCan();
  const [set, { isLoading }] = api.useSetVisitStatusMutation();
  const [moving, setMoving] = useState(false);
  const may = can("schedule", "edit") || can("flow", "edit");
  const steps = [
    { name: "Checked in", at: v.checkedInAt },
    { name: "With the doctor", at: v.visitAt },
    { name: "Diagnostics", at: v.diagnosticsAt },
    { name: "Checkout", at: v.checkoutAt },
    { name: "Done", at: v.doneAt },
  ].filter((s) => s.at);
  const next = [...v.next].sort((a, b) => Number(quiet(v.status, a)) - Number(quiet(v.status, b)));
  const main = next.find((s) => !quiet(v.status, s));
  const canMove = can("schedule", "edit") && (v.status === "BOOKED" || v.status === "CONFIRMED");
  return (
    <>
      <Sheet open={!moving} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader className="p-5 pr-12"><SheetTitle className="wide text-xl font-semibold">{v.kind}</SheetTitle><SheetDescription>{day(v.startsAt)}, {clock(v.startsAt)} to {minuteText(v.startMinute + v.minutes)}</SheetDescription></SheetHeader>
          <div className="grid gap-5 px-5 pb-6">
            <Link href={`/app/patients/${v.patientId}`} className="ring-focus flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm hover:bg-well"><Person name={v.patient} sub={v.mrn} /><ArrowRight className="size-4 shrink-0 text-soft" aria-hidden /></Link>
            <dl>
              <Row label="Now"><Tag tone={VISITS[v.status].tone}>{VISITS[v.status].name}</Tag></Row>
              <Row label="Doctor">{v.doctor}</Row>
              <Row label="Department">{v.department}</Row>
              <Row label="Where">{v.location}, {v.room}</Row>
              {v.reason && <Row label="Reason">{v.reason}</Row>}
              {v.reminderSentAt && <Row label="Reminder">Written {day(v.reminderSentAt)}</Row>}
            </dl>
            {steps.length > 0 && <ol className="grid gap-2.5 text-sm">{steps.map((s) => <li key={s.name} className="flex items-center gap-3"><span aria-hidden className="size-2.5 rounded-full bg-brand" /><span className="flex-1">{s.name}</span><span className="figure text-soft">{clock(s.at!)}</span></li>)}</ol>}
            {may && (next.length > 0 || canMove) && (
              <div className="grid gap-2">
                {next.map((s) => <Button key={s} size="lg" disabled={isLoading} variant={s === main ? "default" : "outline"} className={cn(s === "CANCELLED" && "text-destructive")} onClick={() => act(set({ id: v.id, status: s }), `${v.patient}: ${VISITS[s].name.toLowerCase()}`)}>{BACK[v.status]?.includes(s) ? `Back to “${VISITS[s].name.toLowerCase()}”` : VISITS[s].act}</Button>)}
                {canMove && <Button size="lg" variant="outline" onClick={() => setMoving(true)}><CalendarClock />Move to another time</Button>}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      {moving && <BookingDialog start={{ moveId: v.id, patient: { id: v.patientId, name: v.patient }, doctorId: v.doctorId, kind: v.kind }} onClose={() => { setMoving(false); onClose(); }} />}
    </>
  );
}
