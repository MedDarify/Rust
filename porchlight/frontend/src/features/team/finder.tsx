"use client";

import { Compass, MailOpen, PenLine, Reply, Send, X } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Blocks, Card, Choices, Empty, Load, PageHead, Tag } from "@/components/shared/bits";
import { TradeMark } from "@/components/shared/face";
import { AreaField, errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Finder as FinderView, LeadState, LeadView } from "@/gen/views";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useMe, useParam } from "@/lib/hooks";
import { LEADS, TRADES } from "@/lib/names";
import { ago, when } from "@/lib/time";
import { api } from "@/store/api";

const STATES = ["WAITING", "SENT", "OPENED", "REPLIED", "SKIPPED"] as const satisfies LeadState[];
/** Letters to businesses that could need the shop. */
export function Finding() {
  const q = api.useFinderQuery();
  return (
    <Blocks>
      <PageHead back={{ href: "/app/team/finder", name: "Finding customers" }} title="Letters" note="Your helper looks for businesses near you and writes a first letter. You decide which ones go out." />
      <Load q={q} rows={1} height="h-[60dvh]">{(d) => <Inside data={d} />}</Load>
    </Blocks>
  );
}

function Inside({ data: d }: { data: FinderView }) {
  const [state, setState] = useParam<LeadState>("show", d.counts.WAITING ? "WAITING" : "REPLIED", STATES);
  const [openId, setOpen] = useState<string | null>(null);
  const [picked, pick] = useState<string[]>([]);
  const [send, sending] = api.useSendLeadsMutation();
  const shown = d.leads.filter((l) => l.state === state);
  const open = shown.find((l) => l.id === openId) ?? shown[0];
  const ids = picked.filter((id) => shown.some((l) => l.id === id));
  const toggle = (id: string, on: boolean) => pick(on ? [...picked, id] : picked.filter((x) => x !== id));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Choices label="Which letters" value={state} onChange={(s) => (setState(s), setOpen(null))} options={STATES.map((s) => ({ value: s, label: LEADS[s].name, count: d.counts[s] }))} />
        {state === "WAITING" && ids.length > 0 && <Button disabled={sending.isLoading} onClick={() => void act(send(ids), `${plural(ids.length, "letter")} on the way`).then((ok) => ok && pick([]))}><Send />Send {ids.length} {ids.length === 1 ? "letter" : "letters"}</Button>}
      </div>
      {open ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card className="h-fit p-1.5">
            <ul className="grid gap-0.5">
              {shown.map((l) => (
                <li key={l.id} className={cn("flex items-center gap-2.5 rounded-xl p-2.5", l === open ? "bg-moss-soft" : "hover:bg-panel")}>
                  {state === "WAITING" && <Checkbox aria-label={`Pick the letter to ${l.business}`} checked={ids.includes(l.id)} onCheckedChange={(on) => toggle(l.id, on)} />}
                  <button type="button" aria-current={l === open || undefined} onClick={() => setOpen(l.id)} className="ring-focus flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left"><TradeMark trade={l.trade} /><span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className="truncate font-medium">{l.business}</span><span className="ml-auto shrink-0 text-xs text-soft">{ago(l.at)}</span></span><span className="block truncate text-sm text-soft">{l.reply || l.reason}</span></span></button>
                </li>
              ))}
            </ul>
          </Card>
          <Letter key={open.id} lead={open} />
        </div>
      ) : <Card><Empty icon={Compass} className="py-16" title={state === "WAITING" ? "No letter waits for you" : `Nothing under “${LEADS[state].name}”`}>Your helper writes to a few businesses each day, never to the same one twice.</Empty></Card>}
    </>
  );
}

function Letter({ lead: l }: { lead: LeadView }) {
  const shop = useMe()?.shop;
  const [edit, setEdit] = useState(false);
  const [send, a] = api.useSendLeadsMutation();
  const [skip, b] = api.useSkipLeadsMutation();
  const busy = a.isLoading || b.isLoading;
  return (
    <div className="grid content-start gap-4">
      {l.reply && <section className="grid gap-2 rounded-2xl bg-moss-soft p-4"><h2 className="flex items-center gap-2 text-sm font-medium text-moss-ink"><Reply aria-hidden className="size-4" />{l.business} wrote back</h2><p className="text-[1.0625rem] leading-snug font-semibold">“{l.reply}”</p></section>}
      <Card title={l.business} note={`${TRADES[l.trade].name} in ${l.place}. ${l.reason}.`} action={<Tag tone={LEADS[l.state].tone} icon={l.state === "OPENED" ? MailOpen : undefined}>{LEADS[l.state].name}</Tag>}>
        <article className="grid gap-4 rounded-xl bg-panel p-4">
          <dl className="grid gap-1 border-b pb-4 text-sm">{[["From", shop?.name], ["To", l.email], ["Subject", l.subject]].map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-16 shrink-0 text-soft">{k}</dt><dd className="min-w-0 font-medium break-words">{v}</dd></div>)}</dl>
          <p className="max-w-[68ch] text-[0.9375rem] whitespace-pre-line">{l.body}</p>
        </article>
        {l.state === "WAITING" ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <Button size="lg" disabled={busy} onClick={() => void act(send([l.id]), `The letter to ${l.business} is on the way`)}><Send />Send it</Button>
            <Button size="lg" variant="outline" onClick={() => setEdit(true)}><PenLine />Change it</Button>
            <Button size="lg" variant="outline" disabled={busy} onClick={() => void act(skip([l.id]), "Not sent")}><X />Don’t send</Button>
          </div>
        ) : <p className="text-sm text-soft">{l.state === "SKIPPED" ? "You decided not to send it." : `Sent ${when(l.at)}.`}</p>}
      </Card>
      {edit && <EditLetter lead={l} close={() => setEdit(false)} />}
    </div>
  );
}
function EditLetter({ lead: l, close }: { lead: LeadView; close: () => void }) {
  const { values, text } = useForm({ subject: l.subject, body: l.body });
  const [change, { isLoading, error }] = api.useChangeLeadMutation();
  return (
    <FormDialog open wide onClose={close} title={`Letter to ${l.business}`} submit="Save" busy={isLoading} error={otherError(error, ["subject", "body"])} onSubmit={async () => { if (!(await change({ id: l.id, ...values })).error) close(); }}>
      <TextField label="Subject" error={errorOf(error, "subject")} {...text("subject")} />
      <AreaField label="Letter" className="[&_textarea]:min-h-72" maxLength={2000} error={errorOf(error, "body")} {...text("body")} />
    </FormDialog>
  );
}
