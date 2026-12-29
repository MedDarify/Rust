"use client";

import { Eye } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AgentMark, Choices, Empty, Load, Panel, StateTag } from "@/components/shared/bits";
import { errorOf, otherError, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { ListTable } from "@/components/shared/list-table";
import { Section } from "@/components/shell/section";
import { Button } from "@/components/ui/button";
import { centsOf, count, moneyText, plural, usd } from "@/lib/format";
import { useCan, useParam } from "@/lib/hooks";
import { AGENTS, agentOf, SUGGESTIONS } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago } from "@/lib/time";
import type { Agent, AgentKind, Suggestion } from "@/lib/types";
import { api } from "@/store/api";
import { POLL } from "@/store/hooks";
import { RejectDialog, SuggestionPanel } from "./suggestion";

const NOTE = "Agents read the live numbers and suggest. Nothing happens until a person says yes, unless an admin allows it.";
const KINDS = Object.keys(AGENTS) as AgentKind[];

export function Suggestions() {
  const q = api.useSuggestionsQuery("PENDING", POLL);
  const { data: floor } = api.useFloorQuery(undefined, { skip: !useCan()("floor") });
  const can = useCan();
  const [look, { isLoading }] = api.useLookMutation();
  const [kind, setKind] = useParam<AgentKind | "ALL">("agent", "ALL", KINDS);
  const [rejecting, setRejecting] = useState<Suggestion | null>(null);
  const all = q.data?.suggestions ?? [];
  const lookNow = async () => {
    try {
      const { suggestions } = await look().unwrap();
      const fresh = suggestions.filter((s) => !all.some((a) => a.id === s.id)).length;
      toast.success(fresh ? `Found ${plural(fresh, "new suggestion")}` : "Nothing new right now");
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  return (
    <Section part="Agents" note={NOTE} action={can("agents", "edit") && <Button size="lg" variant="outline" disabled={isLoading} onClick={lookNow}><Eye />Look again now</Button>}>
      <Choices label="Agent" value={kind} onChange={setKind} className="mb-4" options={[{ value: "ALL", label: "All", count: all.length }, ...KINDS.map((k) => ({ value: k, label: AGENTS[k].name, count: all.filter((s) => s.agent === k).length }))]} />
      <Load q={q}>
        {({ suggestions }) => {
          const rows = suggestions.filter((s) => kind === "ALL" || s.agent === kind);
          return rows.length ? <div className="grid gap-3 sm:gap-4">{rows.map((s) => <SuggestionPanel key={s.id} s={s} centers={floor?.centers ?? []} onReject={() => setRejecting(s)} />)}</div> : <Empty title="Nothing to decide">The agents look every few minutes. New suggestions appear here and under the bell.</Empty>;
        }}
      </Load>
      <RejectDialog suggestion={rejecting} onClose={() => setRejecting(null)} />
    </Section>
  );
}

export function Decided() {
  const q = api.useSuggestionsQuery("DECIDED");
  return (
    <Section part="Agents" note={NOTE}>
      <Load q={q} rows={1}>
        {({ suggestions }) => suggestions.length ? (
          <ListTable
            label="Decided suggestions"
            rows={suggestions}
            columns={[
              { name: "Suggestion", cell: (s) => <span className="flex min-w-0 items-center gap-3"><AgentMark kind={s.agent} /><span className="min-w-0"><span className="block truncate font-medium">{s.title}</span><span className="block truncate text-xs text-soft">{s.note || s.reason}</span></span></span> },
              { name: "Decided by", from: "md", cell: (s) => (s.automatic ? "The agent, within its limit" : (s.decidedBy ?? "")) },
              { name: "When", from: "lg", cell: (s) => (s.decidedAt ? ago(s.decidedAt) : "") },
              { name: "Result", right: true, cell: (s) => <StateTag of={SUGGESTIONS} value={s.status} /> },
            ]}
          />
        ) : <Empty title="Nothing decided yet">Approved and rejected suggestions are kept here.</Empty>}
      </Load>
    </Section>
  );
}

export function Rules() {
  const q = api.useAgentsQuery();
  const can = useCan();
  return (
    <Section part="Agents" note={can("admin", "edit") ? NOTE : `${NOTE} Only an admin can change these rules.`}>
      <Load q={q}>{({ agents }) => <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">{agents.map((a) => <Rule key={`${a.kind}${a.enabled}${a.automatic}${a.limit}`} a={a} locked={!can("admin", "edit")} />)}</div>}</Load>
    </Section>
  );
}

function Rule({ a, locked }: { a: Agent; locked: boolean }) {
  const about = agentOf(a.kind);
  const [save, { isLoading, error }] = api.useSaveAgentMutation();
  const { values, set, text } = useForm({ enabled: a.enabled, automatic: a.automatic, limit: moneyText(a.limit) });
  const [wrong, setWrong] = useState("");
  const changed = values.enabled !== a.enabled || values.automatic !== a.automatic || values.limit !== moneyText(a.limit);
  const seen = a.approved + a.rejected;
  return (
    <Panel title={<span className="flex items-center gap-3"><AgentMark kind={a.kind} />{about.name}</span>} action={a.lastLook && <span className="pt-1.5 text-xs text-soft">Looked {ago(a.lastLook)}</span>}>
      <p className="text-sm text-soft">{about.about}</p>
      <dl className="my-4 grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-sm">
        {([["Waiting", count(a.pending)], ["Approved", count(a.approved)], ["Taken over", seen ? `${Math.round((a.approved / seen) * 100)}%` : "–"]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="figure font-semibold">{v}</dd></div>)}
      </dl>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const limit = centsOf(values.limit);
          setWrong(limit === null ? "Enter an amount, such as 500.00." : "");
          if (limit === null) return;
          if ("data" in (await save({ kind: a.kind, enabled: values.enabled, automatic: values.automatic, limit }))) toast.success("Saved");
        }}
      >
        <SwitchField label="Switched on" hint="Off means it stops looking." checked={values.enabled} onChange={(v) => set("enabled", v)} disabled={locked} />
        <SwitchField label="May act alone" hint={about.limit ? "Only up to the limit below. More than that waits for a person." : "Every suggestion is carried out right away."} checked={values.automatic} onChange={(v) => set("automatic", v)} disabled={locked || !values.enabled} />
        {about.limit && <TextField label={about.limit} before="$" inputMode="decimal" readOnly={locked} error={wrong || errorOf(error, "limit")} {...text("limit")} />}
        {otherError(error, ["limit"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["limit"])}</p>}
        {!locked && <SubmitButton busy={isLoading} disabled={isLoading || !changed} variant={changed ? "default" : "secondary"} className="justify-self-start">Save</SubmitButton>}
        {values.automatic && !a.automatic && <p className="text-xs text-soft">{about.limit ? `It then acts alone up to ${usd(centsOf(values.limit) ?? 0)}.` : ""} The activity log names the agent.</p>}
      </form>
    </Panel>
  );
}
