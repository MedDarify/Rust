"use client";

import { ArrowLeft, CornerUpLeft, Loader2, Send, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Choices, Empty, Failed, Load, Loading, PageHead, PersonMark, SearchField, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, otherError, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { MailView } from "@/gen/views";
import { act } from "@/lib/act";
import { useParam, useSearchText } from "@/lib/hooks";
import { LABELS } from "@/lib/names";
import { ago, date, clock } from "@/lib/time";
import { api } from "@/store/api";

function AnswerForm({ letter, onDone }: { letter: MailView; onDone: () => void }) {
  const { data: draft, error: lost, refetch } = api.useMailDraftQuery(letter.id);
  const [answer, { isLoading, error }] = api.useAnswerMailMutation();
  const [v, setV] = useState<{ subject: string; body: string } | null>(null);
  if (!draft) return lost ? <Failed error={lost} retry={refetch} home={false} /> : <Loading rows={1} height="h-52" />;
  const now = v ?? draft;
  return (
    <motion.form initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} noValidate onSubmit={async (e) => {
      e.preventDefault();
      if (await act(answer({ id: letter.id, subject: now.subject, body: now.body }), "Answer saved under Sent")) onDone();
    }} className="grid gap-3 rounded-2xl border bg-sheet p-4">
      <p className="flex items-start gap-2 text-[0.8125rem] text-soft"><Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden />A first version, written from the letter. Check it before you send it.</p>
      <TextField label="Subject" value={now.subject} onChange={(e) => setV({ ...now, subject: e.target.value })} error={errorOf(error, "subject")} />
      <AreaField label="Letter" value={now.body} onChange={(e) => setV({ ...now, body: e.target.value })} className="[&_textarea]:min-h-48" error={errorOf(error, "body")} />
      {!!otherError(error, ["subject", "body"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["subject", "body"])}</p>}
      <div className="flex gap-1.5"><Button type="submit" disabled={isLoading}>{isLoading ? <Loader2 className="animate-spin" /> : <Send />}Send</Button><Button type="button" variant="ghost" onClick={onDone}>Close</Button></div>
    </motion.form>
  );
}

function Letter({ letter: m, onBack }: { letter: MailView; onBack: () => void }) {
  const [change] = api.useChangeMailMutation();
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!m.read && m.box === "IN") void change({ id: m.id, read: true });
  }, [m.id, m.read, m.box, change]);
  return (
    <div className="grid gap-5">
      <header className="flex items-start gap-3">
        <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" onClick={onBack}><ArrowLeft /><span className="sr-only">All letters</span></Button>
        <PersonMark name={m.name} className="size-11 max-sm:hidden" />
        <div className="min-w-0 flex-1"><h2 className="text-lg leading-snug font-semibold tracking-tight">{m.subject}</h2><p className="mt-0.5 text-[0.8125rem] text-soft">{m.box === "SENT" ? "To " : ""}{m.name}, {m.address}</p></div>
        <time className="shrink-0 text-xs text-soft">{date(m.at)}, {clock(m.at)}</time>
      </header>
      {m.box === "IN" && (
        <div className="flex flex-wrap items-center gap-2">
          {m.urgent && <Tag tone="bad">Urgent</Tag>}
          <Choices label="What this letter is" value={m.label ?? "FYI"} onChange={(label) => act(change({ id: m.id, label }))} options={Object.entries(LABELS).map(([value, l]) => ({ value: value as keyof typeof LABELS, label: l.name }))} />
        </div>
      )}
      <p className="max-w-[68ch] leading-relaxed whitespace-pre-line">{m.body}</p>
      {m.box === "SENT" ? <p className="text-[0.8125rem] text-soft">Answered by {m.by}</p> : m.by ? <p className="rounded-xl bg-good-soft px-3.5 py-2.5 text-sm text-good">Answered by {m.by}</p> : writing ? <AnswerForm letter={m} onDone={() => setWriting(false)} /> : <Button className="w-fit" onClick={() => setWriting(true)}><CornerUpLeft />Answer</Button>}
    </div>
  );
}

export function MailPage() {
  const [box, setBox] = useParam<"OPEN" | "IN" | "SENT">("box", "OPEN", ["OPEN", "IN", "SENT"]);
  const { typed, setTyped, calm } = useSearchText();
  const [id, setId] = useParam("letter", "");
  // A link from the finder can point to a letter outside this box, so one list of everything is kept as well.
  const all = api.useMailQuery({});
  const sent = api.useMailQuery({ box: "SENT" });
  const q = api.useMailQuery({ box: box === "SENT" ? "SENT" : "IN", open: box === "OPEN", q: calm }, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const letter = [...(q.data?.mails ?? []), ...(all.data?.mails ?? []), ...(sent.data?.mails ?? [])].find((m) => m.id === id);
  return (
    <>
      <PageHead title="Mail" note="The team’s letters. This is a sample mailbox: nothing you send leaves this app." />
      <div className="glass grid min-h-[60dvh] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl lg:h-[calc(100dvh-10.5rem)] lg:grid-cols-[23rem_minmax(0,1fr)]">
        <div className={cn("flex min-h-0 flex-col border-r p-3", letter && "max-lg:hidden")}>
          <Choices label="Box" value={box} onChange={setBox} options={[{ value: "OPEN", label: "To answer", count: q.data?.open }, { value: "IN", label: "All" }, { value: "SENT", label: "Sent" }]} />
          <SearchField label="Find in the letters" value={typed} onChange={setTyped} className="my-3" />
          <div className="quiet-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <Load q={q}>
              {({ mails }) => mails.length ? (
                <ul>
                  <AnimatePresence initial={false}>
                    {mails.map((m) => (
                      <motion.li key={m.id} layout="position" exit={{ opacity: 0, height: 0 }}>
                        <button type="button" aria-current={m.id === id ? "true" : undefined} onClick={() => setId(m.id)} className={cn("ring-focus flex w-full gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors", m.id === id ? "bg-well" : "hover:bg-panel")}>
                          <span className="relative h-fit"><PersonMark name={m.name} />{!m.read && m.box === "IN" && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sheet bg-[#c9501f]"><span className="sr-only">Not read yet</span></span>}</span>
                          <span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className={cn("truncate text-sm", !m.read && "font-semibold")}>{m.name}</span><span className="ml-auto shrink-0 text-xs text-soft">{ago(m.at)}</span></span><span className={cn("block truncate text-[0.8125rem]", !m.read && "font-medium")}>{m.subject}</span><span className="block truncate text-xs text-soft">{m.body.replace(/\s+/g, " ")}</span>{(m.urgent || (box === "IN" && m.label)) && <span className="mt-1.5 flex gap-1">{m.urgent && <Tag tone="bad">Urgent</Tag>}{box === "IN" && m.label && <Tag tone={LABELS[m.label].tone}>{LABELS[m.label].name}</Tag>}</span>}</span>
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              ) : <Empty title={calm ? "No letter has these words" : "Nothing here"}>{box === "OPEN" && !calm && "Every letter that needs an answer has one."}</Empty>}
            </Load>
          </div>
        </div>
        <div className={cn("quiet-scroll min-h-0 overflow-y-auto p-4 sm:p-7", !letter && "max-lg:hidden")}>
          {letter ? <motion.div key={letter.id} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}><Letter letter={letter} onBack={() => setId("")} /></motion.div> : <div className="grid h-full place-items-center text-center text-sm text-soft">Pick a letter to read it.</div>}
        </div>
      </div>
    </>
  );
}
