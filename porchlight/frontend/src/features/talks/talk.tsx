"use client";

import { ArrowUp, Download, Hand, NotebookText, Play, ThumbsDown, ThumbsUp, Undo2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { Blocks, Card, Dot, KindMark, Load, PageHead, Tag } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { Waveform } from "@/components/shared/waveform";
import { HelperMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { TalkView } from "@/gen/views";
import { act } from "@/lib/act";
import { isNobody, shortName } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { CHANNELS, OUTCOMES } from "@/lib/names";
import { lineAt, spoken, usePlayer } from "@/lib/player";
import { clock, lengthLong, lengthText, when } from "@/lib/time";
import { api } from "@/store/api";
import { CallBack } from "../callback";

export function Talk({ id }: { id: string }) {
  const q = api.useTalkQuery(id);
  return <Blocks><Load q={q} rows={3} height="h-48">{(t) => <Inside talk={t} />}</Load></Blocks>;
}

function Inside({ talk: t }: { talk: TalkView }) {
  const lines = useMemo(() => spoken(t.lines, t.seconds), [t.lines, t.seconds]);
  const player = usePlayer(lines);
  const me = useMe();
  const person = api.usePersonQuery(t.person?.id ?? "", { skip: !t.person }).data;
  const name = t.person?.name ?? "Website visitor";
  const channel = CHANNELS[t.channel];
  const call = t.channel === "PHONE";
  const heard = call && !t.live && lines.length > 0;
  const current = heard && (player.playing || player.at > 0) ? lineAt(lines, player.at) : -1;
  return (
    <>
      <PageHead
        back={{ href: "/app/conversations", name: "Conversations" }}
        face={<KindMark kind={channel} full className="hidden size-14 rounded-2xl sm:grid [&_svg]:size-6" />}
        title={`${channel.talk} ${t.channel === "EMAIL" ? "from" : t.channel === "TEXT" ? "to" : "with"} ${name}`}
        note={<>{t.live ? <span className="inline-flex items-center gap-1.5 font-medium text-moss-ink"><Dot on className="animate-pulse" />Going on right now</span> : `${when(t.startedAt)}${call ? `, ${lengthLong(t.seconds)}` : ""}`}{t.closed && ", outside your opening hours"}{t.test && ", a test that counts nowhere"}</>}
        action={<><Button variant="outline" onClick={() => save(t, name, me?.shop.name ?? "")}><Download />Save a copy</Button>{person && !person.leaveAlone && (person.phone || person.email) && <CallBack person={person} />}</>}
      />
      {heard && <Card><Waveform player={player} lines={lines} marks={t.marks} /></Card>}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title={call ? "What was said" : t.channel === "TEXT" ? "What was sent" : "What was written"} note={t.subject || undefined} action={t.live ? <TakeOver talk={t} /> : undefined}>
          <Lines talk={t} current={current} onPick={heard ? (s) => player.playFrom(s) : undefined} />
          {(t.live || t.channel === "EMAIL" || t.channel === "TEXT") && <Write talk={t} />}
        </Card>
        <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <section className="flex flex-col gap-3 rounded-2xl bg-moss-soft p-4">
            <h2 className="flex items-center gap-2.5 font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-lg bg-sheet text-moss"><NotebookText className="size-4" /></span>In short</h2>
            <p className="text-[1.0625rem] leading-snug font-semibold">{t.short || "It has only just begun."}</p>
            {!t.live && <Tag tone={OUTCOMES[t.outcome].tone} className="w-fit bg-sheet">{OUTCOMES[t.outcome].name}</Tag>}
          </section>
          {t.person && (
            <Card title={isNobody(name) ? "Who is it?" : "Who it was"}>
              <Link href={`/app/people/${t.person.id}`} className="ring-focus -m-1.5 flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-panel"><Face face={t.person.face} className="size-10" /><span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block truncate text-sm text-soft">{person?.phone ?? person?.email ?? "No number yet"}</span></span></Link>
            </Card>
          )}
          {t.marks.length > 0 && (
            <Card title={heard ? "Jump to" : "What came up"}>
              <ul className="grid">
                {t.marks.map((m) => <li key={m.label + m.second} className="border-b py-1.5 first:pt-0 last:border-0 last:pb-0">{heard ? <button type="button" onClick={() => player.playFrom(m.second)} className="ring-focus flex w-full items-center gap-2.5 rounded-lg text-left text-sm font-medium"><span aria-hidden className="grid size-8 place-items-center rounded-lg bg-well"><Play className="size-3 fill-current" /></span><span className="flex-1">{m.label}</span><span className="figure text-phone">{lengthText(m.second)}</span></button> : <span className="block py-1 text-sm font-medium">{m.label}</span>}</li>)}
              </ul>
            </Card>
          )}
          {!t.live && t.channel !== "TEXT" && <Rate key={t.id} talk={t} />}
        </div>
      </div>
    </>
  );
}

function Lines({ talk: t, current, onPick }: { talk: TalkView; current: number; onPick?: (second: number) => void }) {
  const end = useRef<HTMLLIElement>(null);
  const seen = useRef(t.lines.length);
  const n = t.lines.length;
  useEffect(() => {
    if (t.live && n > seen.current) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    seen.current = n;
  }, [n, t.live]);
  const name = t.person ? (isNobody(t.person.name) ? t.person.name : shortName(t.person.name)) : "Visitor";
  const waits = t.live && !t.taken && t.lines.at(-1)?.who === "PERSON";
  return (
    <ol className="-mx-1.5 grid gap-1">
      <AnimatePresence initial={false}>
        {t.lines.map((l, i) => (
          <motion.li key={l.id} layout="position" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-2.5 rounded-xl p-1.5 transition-colors", current === i && "bg-phone-soft")}>
            {onPick ? <button type="button" onClick={() => onPick(l.second)} aria-label={`Play from ${lengthText(l.second)}`} className="ring-focus figure mt-2 h-fit w-9 shrink-0 rounded-sm text-right text-xs text-soft hover:text-phone">{lengthText(l.second)}</button> : null}
            {l.who === "PERSON" ? <Face face={t.person?.face ?? null} /> : <HelperMark className={l.who === "OWNER" ? "bg-moss" : ""} />}
            <div className="min-w-0 flex-1"><p className="text-xs text-soft">{l.who === "PERSON" ? name : l.who === "OWNER" ? "You" : "Your AI helper"}{!onPick && <time className="ml-2">{clock(l.at)}</time>}</p><p className="text-[0.9375rem] break-words whitespace-pre-line">{l.text}</p></div>
          </motion.li>
        ))}
      </AnimatePresence>
      {waits && <li className="flex items-center gap-2.5 p-1.5">{onPick && <span className="w-9" />}<HelperMark /><Typing /></li>}
      <li ref={end} aria-hidden />
    </ol>
  );
}
export const Typing = () => <span role="status" className="flex gap-1"><span className="sr-only">Is thinking</span>{[0, 1, 2].map((i) => <span key={i} aria-hidden className="size-1.5 animate-dot rounded-full bg-moss" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>;

/** The owner speaks, and the helper is quiet. */
function TakeOver({ talk: t }: { talk: TalkView }) {
  const [hand, { isLoading }] = api.useHandMutation();
  return t.taken ? <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void act(hand({ id: t.id, taken: false }), "Your AI helper goes on")}><Undo2 />Give it back</Button> : <Button size="sm" disabled={isLoading} onClick={() => void act(hand({ id: t.id, taken: true }), "It’s yours. Your AI helper is quiet now.")}><Hand />Take over</Button>;
}
function Write({ talk: t }: { talk: TalkView }) {
  const [text, setText] = useState("");
  const [say, { isLoading }] = api.useSayMutation();
  const send = async () => {
    if (text.trim() && (await act(say({ id: t.id, text: text.trim() }), t.live ? undefined : "Sent"))) setText("");
  };
  return (
    <form className="mt-auto grid gap-2" onSubmit={(e) => (e.preventDefault(), void send())}>
      <div className="flex items-end gap-2">
        <Textarea aria-label="Your answer" placeholder={t.live && !t.taken ? "Write something yourself. Your AI helper is quiet from then on." : `Write to ${t.person ? shortName(t.person.name) : "the visitor"}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && t.channel !== "EMAIL") { e.preventDefault(); void send(); } }} className="max-h-48 min-h-10 bg-sheet" />
        <Button type="submit" size="icon-lg" aria-label="Send" disabled={!text.trim() || isLoading}><ArrowUp /></Button>
      </div>
    </form>
  );
}

/** Whether the helper did well. A "no" opens a line to say why. */
function Rate({ talk: t }: { talk: TalkView }) {
  const [rate] = api.useRateMutation();
  const [note, setNote] = useState(t.ratingNote);
  const set = (rating: 1 | -1) => void act(rate({ id: t.id, rating: t.rating === rating ? null : rating, note: "" }));
  return (
    <Card night title="Did your AI do well?" note="Your answer shows up in the results.">
      <div className="grid grid-cols-2 gap-2">
        <Button variant={t.rating === 1 ? "light" : "lift"} aria-pressed={t.rating === 1} onClick={() => set(1)}><ThumbsUp />Yes</Button>
        <Button variant={t.rating === -1 ? "light" : "lift"} aria-pressed={t.rating === -1} onClick={() => set(-1)}><ThumbsDown />Not really</Button>
      </div>
      {t.rating === -1 && (
        <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), void act(rate({ id: t.id, rating: -1, note }), "Thank you, noted"))}>
          <input aria-label="What went wrong?" placeholder="What went wrong?" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="h-9 min-w-0 flex-1 rounded-lg bg-pine-lift px-3 text-sm text-white outline-none placeholder:text-pine-soft focus-visible:ring-3 focus-visible:ring-white/40" />
          <Button type="submit" variant="light">Save</Button>
        </form>
      )}
    </Card>
  );
}

/** The whole conversation as a text file. */
function save(t: TalkView, name: string, shop: string) {
  const head = `${CHANNELS[t.channel].talk}, ${name}\n${shop}, ${when(t.startedAt)}\n\nIn short: ${t.short}\n\n`;
  const body = t.lines.map((l) => `[${t.channel === "PHONE" ? lengthText(l.second) : clock(l.at)}] ${l.who === "PERSON" ? name : l.who === "OWNER" ? "You" : "AI helper"}: ${l.text}`).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([head + body + "\n"], { type: "text/plain;charset=utf-8" }));
  a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${t.startedAt.slice(0, 10)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
