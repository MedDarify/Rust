"use client";

import { ArrowUpRight, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { Orb } from "@/components/art/logo";
import { Change, Choices, Empty, Figure, Figures, Filter, Load, Pager, SearchField, StateTag, Tag } from "@/components/shared/bits";
import { ListTable } from "@/components/shared/list-table";
import { AreaField, errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { act } from "@/lib/act";
import { change, count, mad, plural } from "@/lib/format";
import { useCan, useNow, useParam, useSearchText } from "@/lib/hooks";
import { CASE, picks, SEVERITY, TROUBLE } from "@/lib/names";
import { ago, length, when } from "@/lib/time";
import type { Rule } from "@/lib/types";
import { api } from "@/store/api";
import { toast } from "sonner";

const SIZE = 20;
export function Exceptions() {
  const can = useCan();
  const now = useNow();
  const { typed, setTyped, calm } = useSearchText();
  const [state, setState] = useParam("state", "", ["", "RESOLVED", "ALL"]);
  const [kind, setKind] = useParam("kind", "");
  const [page, setPage] = useParam("page", "1");
  const n = Math.max(1, Number(page) || 1);
  const q = api.useCasesQuery({ q: calm, state, kind, page: n, size: SIZE });
  const [open, setOpen] = useState<"" | "new" | "rules">("");
  return (
    <Page crumbs={[{ name: "Operations" }, { name: "Exceptions" }]} title="Exceptions" note="Everything that went wrong, the most expensive first." actions={<><Button variant="outline" onClick={() => setOpen("rules")}><SlidersHorizontal />Rules</Button>{can("case") && <Button onClick={() => setOpen("new")}><Plus />Log a problem</Button>}</>}>
      <Load q={q}>
        {(d) => (
          <>
            <Figures>
              <Figure label="Open" value={count(d.open)} chip={d.critical > 0 && <Tag tone="bad">{d.critical} critical</Tag>} />
              <Figure label="At stake" value={count(d.impact)}>MAD, estimated</Figure>
              <Figure label="Time to close" value={d.avgMinutes ? length(d.avgMinutes) : "none yet"} chip={<Change value={change(d.avgMinutes, d.avgBefore)} good="down" />}>{d.avgBefore ? `half are faster, ${length(d.avgBefore)} the weeks before` : "half are faster"}</Figure>
              <Figure label="Closed in 30 days" value={count(d.resolved)}>{plural(d.byAgents, "case")} closed by agents</Figure>
            </Figures>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Choices label="State" value={state} onChange={(v) => { setState(v); setPage("1"); }} options={[{ value: "", label: "Open", count: d.open }, { value: "RESOLVED", label: "Closed" }, { value: "ALL", label: "All" }]} />
              <SearchField label="Number, customer, word" value={typed} onChange={setTyped} className="w-60 max-sm:w-full lg:ml-auto" />
              <Filter label="Kind" value={kind} onChange={(v) => { setKind(v); setPage("1"); }} all="All kinds" options={picks(TROUBLE)} />
            </div>
            {d.exceptions.length ? (
              <ListTable
                label="Exceptions"
                rows={d.exceptions}
                href={(e) => `/app/exceptions/${e.id}`}
                small={(e) => <>{e.customer || "no customer"}, {TROUBLE[e.kind] ?? e.kind}</>}
                columns={[
                  { name: "Case", cell: (e) => <span className="block leading-snug"><span className="block truncate font-medium">{e.title}</span><span className="figure block truncate text-xs text-soft">{e.id}{e.shipment && `, ${e.shipment}`}</span></span> },
                  { name: "Kind", from: "md", cell: (e) => TROUBLE[e.kind] ?? e.kind },
                  { name: "Customer", from: "lg", cell: (e) => e.customer || <span className="text-soft">none</span> },
                  { name: "Found by", from: "xl", cell: (e) => <span className="flex items-center gap-1.5">{e.agent && <Orb className="size-5" />}<span className="truncate">{e.agent ? e.openedBy.replace(/^Rule: /, "") : e.openedBy}</span></span> },
                  { name: "With", from: "lg", cell: (e) => e.owner || <span className="text-soft">nobody yet</span> },
                  { name: "At stake", from: "md", right: true, cell: (e) => <span className="figure whitespace-nowrap">{e.impact > 0 ? mad(e.impact) : <span className="text-soft">nothing</span>}</span> },
                  { name: state === "RESOLVED" ? "Closed" : "Answer until", from: "md", cell: (e) => <span className="figure whitespace-nowrap">{e.resolvedAt ? when(e.resolvedAt) : <span className={now && Date.parse(e.dueAt) < now ? "text-bad-ink" : ""}>{now && Date.parse(e.dueAt) < now ? `was due ${ago(e.dueAt, now)}` : when(e.dueAt)}</span>}</span> },
                  { name: "State", right: true, cell: (e) => <span className="inline-flex flex-wrap justify-end gap-1">{e.state !== "RESOLVED" && <StateTag of={SEVERITY} value={e.severity} />}<StateTag of={CASE} value={e.state} className="max-md:hidden" /></span> },
                ]}
              />
            ) : <Empty title={calm || kind ? "Nothing fits" : state === "" ? "Nothing is wrong" : "No case here"}>{state === "" && !calm && !kind ? "New problems show up here as soon as a rule or a person finds them." : "Try fewer filters."}</Empty>}
            <Pager page={n} pages={Math.ceil(d.total / SIZE)} onChange={(p) => setPage(String(p))} />
          </>
        )}
      </Load>
      {open === "new" && <NewCase onClose={() => setOpen("")} />}
      {open === "rules" && <RulesDialog onClose={() => setOpen("")} />}
    </Page>
  );
}

const ALSO: [string, string, string][] = [["TELL_CUSTOMER", "Tell the customer", "The Customer Agent prepares a message."], ["ASK_DRIVER", "Ask the driver", "Prepares a message to the driver."], ["WATCH", "Watch the truck closely", "The Route Agent checks it more often."]];
export function NewCase({ onClose, shipment = "" }: { onClose: () => void; shipment?: string }) {
  const router = useRouter();
  const { values: v, set, text } = useForm({ kind: "LATE", severity: "MEDIUM", shipment, title: "", summary: "", also: [] as string[] });
  const [open, { isLoading, error }] = api.useOpenCaseMutation();
  return (
    <FormDialog open wide onClose={onClose} title="Log a problem" note="Something the rules did not see." submit="Open the case" busy={isLoading} error={otherError(error, ["kind", "severity", "shipment", "title"])} onSubmit={async () => { const r = await open(v); if (r.data) { toast.success(`${r.data.id} is open`); onClose(); router.push(`/app/exceptions/${r.data.id}`); } }}>
      <Choices label="What happened?" value={v.kind} onChange={(k) => set("kind", k)} options={picks(TROUBLE)} className="max-w-full flex-wrap rounded-2xl" />
      <TextField label="In a few words" placeholder="Two pallets are wet" autoFocus {...text("title")} error={errorOf(error, "title")} />
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Shipment" placeholder="WB-46475" hint="Leave it empty when there is none" {...text("shipment")} error={errorOf(error, "shipment")} /><PickField label="How bad is it?" value={v.severity} onChange={(x) => set("severity", x)} options={picks(SEVERITY)} error={errorOf(error, "severity")} /></div>
      <AreaField label="What do you know so far?" {...text("summary")} maxLength={1000} />
      <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-medium">And also</legend>{ALSO.map(([key, name, note]) => <Tick key={key} name={name} note={note} on={v.also.includes(key)} onChange={(on) => set("also", on ? [...v.also, key] : v.also.filter((x) => x !== key))} />)}</fieldset>
    </FormDialog>
  );
}
export function Tick({ name, note, on, onChange, disabled }: { name: string; note?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return <label className={cn("flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-[0.8125rem]", on && "border-tint-line bg-tint")}><Checkbox className="mt-0.5" checked={on} disabled={disabled} onCheckedChange={(x) => onChange(x === true)} /><span><span className="block font-medium">{name}</span>{note && <span className="text-xs text-soft">{note}</span>}</span></label>;
}

const WHEN: Record<string, { name: string; over: string; unit: string }> = { LATE: { name: "A truck runs late", over: "Later than", unit: "min" }, COLD: { name: "A cold load gets warm", over: "Warmer than allowed by", unit: "°C" }, PAPER: { name: "A signed note is missing", over: "Missing for", unit: "hours" } };
const THEN: Record<string, string> = { OPEN: "Open a case", CRITICAL: "Mark it as critical", TELL_CUSTOMER: "Prepare a message to the customer", ASK_DRIVER: "Prepare a message to the driver" };
const FREE: Record<string, string> = { ASK: "Only open the case", DRAFT: "Prepare it, a person sends it", AUTO: "Do it alone, inside the limits" };

function RulesDialog({ onClose }: { onClose: () => void }) {
  const q = api.useRulesQuery();
  const can = useCan();
  const now = useNow();
  const [edit, setEdit] = useState<Rule | "new" | null>(null);
  const [save] = api.useSaveRuleMutation();
  if (edit) return <RuleDialog rule={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />;
  return (
    <FormDialog open wide last onClose={onClose} title="Rules" note="They look at every truck and paper, day and night, and open the cases." submit="Done" busy={false} onSubmit={onClose}>
      <Load q={q} rows={2}>
        {({ rules }) => (
          <ul className="grid gap-2">
            {rules.map((r) => (
              <li key={r.id} className="rounded-xl border p-3.5">
                <SwitchField label={r.name} checked={r.on} disabled={!can("case")} onChange={(on) => act(save({ ...r, on }), on ? "The rule is on" : "The rule is off")} hint={`${WHEN[r.when]?.over ?? "Over"} ${r.over} ${WHEN[r.when]?.unit ?? r.unit}: ${r.actions.map((t) => (THEN[t] ?? t).toLowerCase()).join(", ")}.`} />
                <p className="mt-2 flex items-center justify-between text-xs text-soft"><span>{r.runs ? `Ran ${plural(r.runs, "time")}, last ${r.lastAt ? ago(r.lastAt, now || Date.parse(r.lastAt)) : ""}` : "Never ran so far"}</span>{can("case") && <button type="button" className="ring-focus rounded-sm underline underline-offset-4 hover:text-ink" onClick={() => setEdit(r)}>Change</button>}</p>
              </li>
            ))}
          </ul>
        )}
      </Load>
      {can("case") && <Button type="button" variant="outline" className="justify-self-start" onClick={() => setEdit("new")}><Plus />Add a rule</Button>}
    </FormDialog>
  );
}
function RuleDialog({ rule, onClose }: { rule?: Rule; onClose: () => void }) {
  const { values: v, set, text } = useForm({ name: rule?.name ?? "", when: rule?.when ?? "LATE", over: String(rule?.over ?? 30), actions: rule?.actions ?? ["OPEN"], level: rule?.level ?? "DRAFT" });
  const [save, { isLoading, error }] = api.useSaveRuleMutation();
  const [drop] = api.useDropRuleMutation();
  return (
    <FormDialog open wide onClose={onClose} title={rule ? "Change the rule" : "Add a rule"} submit="Save the rule" busy={isLoading} error={otherError(error, ["name", "when", "over", "actions", "level"])} onSubmit={async () => { if (await act(save({ id: rule?.id ?? "", name: v.name, when: v.when, over: Number(v.over) || 0, unit: WHEN[v.when].unit, actions: v.actions, level: v.level, on: rule?.on ?? true }), "Rule saved")) onClose(); }}>
      <TextField label="Name" autoFocus {...text("name")} error={errorOf(error, "name")} />
      <div className="grid gap-4 sm:grid-cols-2"><PickField label="When" value={v.when} onChange={(x) => set("when", x)} options={picks(WHEN)} error={errorOf(error, "when")} /><TextField label={WHEN[v.when].over} type="number" min={0} after={WHEN[v.when].unit} {...text("over")} error={errorOf(error, "over")} /></div>
      <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 text-sm font-medium">Then</legend>{Object.entries(THEN).map(([key, name]) => <Tick key={key} name={name} on={v.actions.includes(key)} onChange={(on) => set("actions", on ? [...v.actions, key] : v.actions.filter((x) => x !== key))} />)}</fieldset>
      {errorOf(error, "actions") && <p role="alert" className="text-sm text-destructive">{errorOf(error, "actions")}</p>}
      <PickField label="How free is it?" value={v.level} onChange={(x) => set("level", x)} options={picks(FREE)} error={errorOf(error, "level")} />
      {rule && <Button type="button" variant="ghost" size="sm" className="justify-self-start text-bad-ink" onClick={async () => { if (await act(drop(rule.id), "The rule is gone")) onClose(); }}><Trash2 />Delete this rule</Button>}
    </FormDialog>
  );
}
export const CaseLink = ({ id, children }: { id: string; children: React.ReactNode }) => <Link href={`/app/exceptions/${id}`} className="ring-focus inline-flex items-center gap-1 rounded-sm underline underline-offset-4">{children}<ArrowUpRight className="size-3.5" /></Link>;
