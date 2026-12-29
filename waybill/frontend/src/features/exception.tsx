"use client";

import { Check, RotateCcw, Send, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { Card, Choices, Empty, Figure, Figures, Load, Pair, Panel, StateTag, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, SwitchField, useForm } from "@/components/shared/form";
import { History } from "@/components/shipment/history";
import { WayStrip } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { act } from "@/lib/act";
import { count, whole } from "@/lib/format";
import { useCan, useNow } from "@/lib/hooks";
import { CASE, SEVERITY, TROUBLE } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago, length, when } from "@/lib/time";
import type { Draft, Exception, ExceptionFile } from "@/lib/types";
import { api } from "@/store/api";
import { CaseLink } from "./exceptions";

export function ExceptionPage({ id }: { id: string }) {
  const q = api.useCaseQuery(id);
  return q.data ? <Case key={id} file={q.data} /> : <Page crumbs={[{ name: "Exceptions", href: "/app/exceptions" }, { name: id }]} title={id}><Load q={q}>{() => null}</Load></Page>;
}

function Case({ file }: { file: ExceptionFile }) {
  const e = file.exception;
  const can = useCan();
  const now = useNow() || Date.parse(e.openedAt);
  const { data: me } = api.useMeQuery();
  const [change, { isLoading }] = api.useChangeCaseMutation();
  const [closing, setClosing] = useState(false);
  const { data: ship } = api.useShipmentQuery(e.shipment, { skip: !e.shipment });
  const { data: detour } = api.useDetourQuery(e.shipment, { skip: !e.shipment || e.kind !== "LATE" || ship?.shipment.state !== "MOVING" });
  const { data: asks } = api.useProposalsQuery({ q: `=${e.id}`, state: "ALL", size: 20 });
  const over = e.state === "RESOLVED";
  const due = Date.parse(e.dueAt);
  const open = Math.round(((e.resolvedAt ? Date.parse(e.resolvedAt) : now) - Date.parse(e.openedAt)) / 60_000);
  const own = me?.user.name ?? "";
  return (
    <Page
      crumbs={[{ name: "Exceptions", href: "/app/exceptions" }, { name: e.id }]}
      title={whole(e.title)}
      tag={<><StateTag of={SEVERITY} value={e.severity} /><StateTag of={CASE} value={e.state} /></>}
      note={e.summary}
      actions={can("case") && (over ? <Button variant="outline" disabled={isLoading} onClick={() => act(change({ id: e.id, state: "OPEN" }), "The case is open again")}><RotateCcw />Open again</Button> : <>{e.owner !== own && <Button variant="outline" disabled={isLoading} onClick={() => act(change({ id: e.id, owner: own, state: "WORKING" }), "The case is yours")}><UserPlus />I take it</Button>}<Button onClick={() => setClosing(true)}><Check />Close the case</Button></>)}
    >
      <Figures>
        <Figure label="At stake" value={count(e.impact)}>MAD, estimated</Figure>
        <Figure label={over ? "Was open for" : "Open for"} value={length(open)}>since {when(e.openedAt)}</Figure>
        <Figure label={over ? "Closed" : "Answer until"} value={<span className={cn(!over && due < now && "text-bad-ink")}>{when(over ? e.resolvedAt! : e.dueAt)}</span>} chip={!over && due < now && <Tag tone="bad">too late</Tag>}>{over ? e.outcome : due > now ? ago(e.dueAt, now) : `was due ${ago(e.dueAt, now)}`}</Figure>
        <Figure label="With" value={<span className="text-xl leading-10">{e.owner || "nobody yet"}</span>}>found by {e.openedBy.replace(/^Rule: /, "the rule “").concat(e.openedBy.startsWith("Rule: ") ? "”" : "")}</Figure>
      </Figures>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <Panel title="The facts" action={e.shipment && <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/app/shipments/${e.shipment}`} />}>Open {e.shipment}</Button>}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 sm:grid-cols-4">
              <Pair label="Kind">{TROUBLE[e.kind] ?? e.kind}</Pair>
              {e.customer && <Pair label="Customer"><Link className="underline underline-offset-4" href={`/app/customers/${e.customerId}`}>{e.customer}</Link></Pair>}
              {e.driver && <Pair label="Driver">{e.driver}{e.vehicle && `, ${e.vehicle}`}</Pair>}
              {e.facts.map((f) => <Pair key={f.label} label={f.label} tone={f.tone === "bad" || f.tone === "warn" || f.tone === "good" ? f.tone : undefined}>{f.value}</Pair>)}
              {e.cause && <Pair label="Cause" className="col-span-2">{e.cause}</Pair>}
            </dl>
            {ship && ship.shipment.state === "MOVING" && <Card className="mt-4 p-4 [&_.bg-panel]:bg-sheet"><WayStrip shipment={ship.shipment} legs={ship.legs} detour={detour} /></Card>}
          </Panel>
          <Panel title="What happened"><NoteBox id={e.id} may={can("case")} /><History items={file.history} /></Panel>
        </div>
        <div className="grid min-w-0 content-start gap-4">
          {!!asks?.proposals.length && (
            <Panel tone="agent" title={<ByAgent>{asks.proposals.some((p) => p.state === "WAITING") ? "What the agents suggest" : "What the agents did"}</ByAgent>}>
              <div className="grid gap-2">{[...asks.proposals].sort((a, b) => Number(b.state === "WAITING") - Number(a.state === "WAITING")).filter((p) => p.state !== "GONE").slice(0, 4).map((p) => <ProposalCard key={p.id} proposal={p} />)}</div>
            </Panel>
          )}
          {file.draft.text && !over && <CaseDraft file={file} />}
          {file.pattern && <Panel title="This happened before"><p className="-mt-2 text-[0.8125rem] text-soft">{file.pattern}</p></Panel>}
          {file.similar.length > 0 && <Panel title="Similar cases"><ul className="grid gap-1.5">{file.similar.slice(0, 4).map((s) => <li key={s.id} className="rounded-xl bg-sheet px-3 py-2.5 text-[0.8125rem]"><CaseLink id={s.id}>{s.title}</CaseLink><p className="mt-0.5 text-xs text-soft">{s.outcome || "still open"}, {when(s.resolvedAt ?? s.openedAt)}</p></li>)}</ul></Panel>}
          {!asks?.proposals.length && !file.draft.text && !file.pattern && !file.similar.length && <Empty title="No suggestion">The agents have no idea for this case. Write down what you find out.</Empty>}
        </div>
      </div>
      {closing && <CloseDialog e={e} onClose={() => setClosing(false)} />}
    </Page>
  );
}

function NoteBox({ id, may }: { id: string; may: boolean }) {
  const [text, setText] = useState("");
  const [change, { isLoading }] = api.useChangeCaseMutation();
  if (!may) return null;
  return (
    <form className="mb-5 rounded-xl bg-sheet p-2" onSubmit={async (ev) => { ev.preventDefault(); if (text.trim() && (await act(change({ id, note: text.trim() }), "Note saved"))) setText(""); }}>
      <Textarea aria-label="Write a note" placeholder="What did you find out?" value={text} maxLength={1000} onChange={(ev) => setText(ev.target.value)} className="min-h-12 border-0 px-2 shadow-none focus-visible:ring-0 dark:bg-transparent" />
      <div className="flex justify-end"><Button type="submit" size="sm" variant="dark" disabled={!text.trim() || isLoading}>Save note</Button></div>
    </form>
  );
}

export const TONES = [{ value: "PLAIN", label: "Plain" }, { value: "WARM", label: "Friendly" }, { value: "SHORT", label: "Short" }];
/** The message to the customer, written from live data. A tone writes it again. */
function CaseDraft({ file }: { file: ExceptionFile }) {
  const { exception: e } = file;
  const can = useCan();
  const [draft, setDraft] = useState<Draft>(file.draft);
  const [text, setText] = useState(file.draft.text);
  const [write, { isLoading: writing }] = api.useDraftMutation();
  const [send, { isLoading }] = api.useSendMutation();
  const [sent, setSent] = useState(false);
  if (sent) return <Panel tone="agent" title={<ByAgent>Message sent</ByAgent>}><p className="-mt-1 text-[0.8125rem]">{draft.to} has your message. The answer comes into the <Link href="/app/inbox" className="underline underline-offset-4">inbox</Link>.</p></Panel>;
  return (
    <Panel tone="agent" title={<ByAgent>Message for {draft.to || (draft.driver ? "the driver" : "the customer")}</ByAgent>}>
      <Choices label="Tone" value={draft.tone} options={TONES} className="mb-2.5 bg-sheet/70" onChange={async (tone) => {
        const r = await write({ shipment: e.shipment, tone, topic: e.kind === "OTHER" ? "CASE" : e.kind, driver: draft.driver });
        if (r.data) { setDraft(r.data); setText(r.data.text); } else toast.error(messageOf(r.error));
      }} />
      <Textarea aria-label="Message" value={text} onChange={(ev) => setText(ev.target.value)} className={cn("min-h-36 border-tint-line bg-sheet dark:bg-sheet", writing && "opacity-60")} />
      <p className="mt-1.5 text-xs text-soft">{draft.why}</p>
      {can("message") && <Button className="mt-3" variant="dark" disabled={isLoading || !text.trim()} onClick={async () => { if (await act(send({ ...(draft.thread ? { thread: draft.thread } : draft.driver ? { kind: "DRIVER", driverId: e.driverId, name: draft.to, subject: e.title } : { kind: "CUSTOMER", customerId: e.customerId, name: draft.to, company: e.customer, subject: e.title }), shipment: e.shipment, text, drafted: text === draft.text, template: text === draft.text ? draft.template : "" }), "Message sent")) setSent(true); }}><Send />Send message</Button>}
    </Panel>
  );
}

const OUTCOMES = ["Delivered in a new window", "Delivered late, customer agreed", "Papers arrived", "Problem solved on the way", "Customer gets money back", "It was a false alarm"];
const CAUSES = ["Traffic or road works", "Loading took longer", "Waiting at the gate", "Breakdown", "Wrong address or paper", "Weather", "Something else"];
function CloseDialog({ e, onClose }: { e: Exception; onClose: () => void }) {
  const can = useCan();
  const { values: v, set, text } = useForm({ outcome: "", cause: "", note: "", tell: false });
  const [close, { isLoading, error }] = api.useCloseCaseMutation();
  return (
    <FormDialog open onClose={onClose} title={`Close ${e.id}`} note="A few words help the agents to see the same problem next time." submit="Close the case" busy={isLoading} error={otherError(error, ["outcome"])} onSubmit={async () => { if (await act(close({ id: e.id, ...v, cause: v.cause || e.cause }), `${e.id} is closed`)) onClose(); }}>
      <PickField label="How did it end?" value={v.outcome} onChange={(x) => set("outcome", x)} options={OUTCOMES.map((o) => ({ value: o, label: o }))} error={errorOf(error, "outcome")} />
      <PickField label="What was the cause?" value={v.cause} onChange={(x) => set("cause", x)} hint={e.cause ? `Now: ${e.cause}` : undefined} options={CAUSES.map((o) => ({ value: o, label: o }))} />
      <AreaField label="Anything else" {...text("note")} maxLength={500} />
      {e.shipment && can("message") && <SwitchField label="Tell the customer" hint="Sends a short message that it is solved." checked={v.tell} onChange={(x) => set("tell", x)} />}
    </FormDialog>
  );
}
