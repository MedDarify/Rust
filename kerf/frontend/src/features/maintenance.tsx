"use client";

import { Check, Hammer, Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Empty, Load, StateTag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { useCan } from "@/lib/hooks";
import { picks, SEVERITIES, TICKETS } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Ticket } from "@/lib/types";
import { api } from "@/store/api";
import { LinkRow } from "./production";

/** Repairs as three columns, from reported to fixed. */
export function Maintenance() {
  const q = api.useTicketsQuery("");
  const can = useCan();
  const [adding, setAdding] = useState(false);
  return (
    <Section part="Production" action={can("floor", "edit") && <Button size="lg" onClick={() => setAdding(true)}><Plus />Report a fault</Button>}>
      <Load q={q} rows={2}>
        {({ tickets }) => tickets.length ? (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {(["OPEN", "STARTED", "DONE"] as const).map((state) => {
              const rows = tickets.filter((t) => t.status === state);
              return (
                <section key={state} aria-label={TICKETS[state].name} className="rounded-2xl bg-well/70 p-2.5">
                  <h2 className="flex items-center justify-between px-2 pt-1 pb-3 text-sm font-medium">{TICKETS[state].name}<span className="figure text-soft">{rows.length}</span></h2>
                  <ul className="grid gap-2.5">{rows.slice(0, state === "DONE" ? 8 : undefined).map((t) => <TicketCard key={t.id} t={t} />)}</ul>
                  {!rows.length && <p className="px-2 pb-2 text-sm text-soft">Nothing here.</p>}
                </section>
              );
            })}
          </div>
        ) : <Empty title="Nothing is broken">When a machine makes trouble, report it here.</Empty>}
      </Load>
      {adding && <FaultForm onClose={() => setAdding(false)} />}
    </Section>
  );
}

function TicketCard({ t }: { t: Ticket }) {
  const can = useCan();
  const [move, { isLoading }] = api.useMoveTicketMutation();
  return (
    <li className={cn("lift rounded-xl bg-sheet p-4 text-sm", t.status === "DONE" && "opacity-80")}>
      <p className="flex items-center justify-between gap-2 text-xs text-soft"><span>{t.number}, {ago(t.closedAt ?? t.openedAt)}</span>{t.status !== "DONE" && <StateTag of={SEVERITIES} value={t.severity} />}</p>
      <h3 className="mt-2 font-semibold">{t.title}</h3>
      {t.detail && <p className="mt-1 text-soft">{t.detail}</p>}
      <p className="mt-2"><LinkRow href={`/app/work-centers/${t.centerId}`}>{t.centerName}</LinkRow><span className="text-soft">, reported by {t.openedBy}</span></p>
      {can("floor", "edit") && t.status !== "DONE" && <div className="mt-3">{t.status === "OPEN" ? <Button disabled={isLoading} onClick={() => act(move({ id: t.id, action: "START" }), "The repair has started")}><Hammer />Start the repair</Button> : <Button disabled={isLoading} onClick={() => act(move({ id: t.id, action: "DONE" }), "Fixed")}><Check />It is fixed</Button>}</div>}
    </li>
  );
}

export function FaultForm({ centerId = "", onClose }: { centerId?: string; onClose: () => void }) {
  const { data } = api.useFloorQuery();
  const [open, { isLoading, error }] = api.useOpenTicketMutation();
  const { values, set, text } = useForm({ centerId, title: "", detail: "", severity: "NORMAL" });
  return (
    <FormDialog open onClose={onClose} title="Report a fault" note="The machine may go on working. Mark it as stopped when it can’t." submit="Report" busy={isLoading} error={otherError(error, ["centerId", "title", "detail"])} onSubmit={async () => { if ("data" in (await open(values))) onClose(); }}>
      <PickField label="Machine" value={values.centerId} onChange={(v) => set("centerId", v)} error={errorOf(error, "centerId")} options={(data?.centers ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      <TextField label="What is wrong" placeholder="Coolant leaks at the pump" error={errorOf(error, "title")} {...text("title")} />
      <PickField label="How urgent" value={values.severity} onChange={(v) => set("severity", v)} options={picks({ LOW: SEVERITIES.LOW, NORMAL: SEVERITIES.NORMAL, HIGH: SEVERITIES.HIGH })} />
      <AreaField label="Details" error={errorOf(error, "detail")} {...text("detail")} />
    </FormDialog>
  );
}
