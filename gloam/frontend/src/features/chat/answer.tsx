"use client";

import { Check, ChevronDown, Copy, FileText, RotateCw, ThumbsDown, ThumbsUp, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { LogoMark } from "@/components/shell/logo";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { FileRef, MessageView, Source, Step } from "@/gen/views";
import { act } from "@/lib/act";
import { count, plural, took } from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { bare, type Part, rich, type Run } from "@/lib/rich";
import { useSpeak } from "@/lib/speech";
import type { Live } from "@/store";
import { api } from "@/store/api";
import { BlockView } from "./blocks";
import { useModels } from "./composer";

const Words = ({ runs }: { runs: Run[] }) => runs.map((r, i) => (r.bold ? <strong key={i} className="font-semibold">{r.text}</strong> : <span key={i}>{r.text}</span>));
function PartView({ part }: { part: Part }) {
  if ("runs" in part) return part.type === "h" ? <h3 className="mt-1 font-semibold"><Words runs={part.runs} /></h3> : <p className="whitespace-pre-line"><Words runs={part.runs} /></p>;
  const List = part.type;
  return <List className={cn("grid gap-1.5 pl-5", part.type === "ul" ? "list-disc" : "list-decimal", "marker:text-soft")}>{part.items.map((r, i) => <li key={i} className="pl-1"><Words runs={r} /></li>)}</List>;
}
export const Rich = ({ text, writing }: { text: string; writing?: boolean }) => (
  <div className={cn("grid max-w-[68ch] gap-3 text-[0.9375rem] leading-relaxed", writing && "[&>*:last-child]:after:ml-1 [&>*:last-child]:after:inline-block [&>*:last-child]:after:h-[1em] [&>*:last-child]:after:w-[3px] [&>*:last-child]:after:translate-y-[2px] [&>*:last-child]:after:animate-pulse [&>*:last-child]:after:rounded-full [&>*:last-child]:after:bg-[#ff7f4d]")}>
    {rich(text).map((p, i) => <PartView key={i} part={p} />)}
  </div>
);

/** What was done on the way to the answer. Open while it works, one line when it is done. */
function Steps({ steps, ms, working }: { steps: Step[]; ms?: number; working?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!steps.length && !working) return null;
  const show = working || open;
  return (
    <div className="mb-3 w-fit max-w-full rounded-2xl bg-well/70 text-[0.8125rem]">
      <button type="button" disabled={working} aria-expanded={show} onClick={() => setOpen(!open)} className="ring-focus flex h-9 items-center gap-2 rounded-2xl px-3.5 text-soft hover:text-ink">
        {working ? <><span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-[#ff7f4d]/60" /><span className="relative size-2 rounded-full bg-[#ff7f4d]" /></span>{steps.at(-1)?.name ?? "Reading the question"}</> : <><Check className="size-3.5 text-good" aria-hidden />{plural(steps.length, "step")}{ms ? ` in ${took(ms)}` : ""}<ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden /></>}
      </button>
      <AnimatePresence initial={false}>
        {show && steps.length > 0 && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            {steps.map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex gap-2.5 px-3.5 pb-2 last:pb-3">
                <Check className="mt-0.5 size-3.5 shrink-0 text-good" aria-hidden /><span><span className="font-medium">{s.name}</span>{s.detail && <span className="block text-soft">{s.detail}</span>}</span>
              </motion.li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  );
}

const chip = "ring-focus inline-flex h-8 max-w-64 items-center gap-1.5 rounded-full border bg-sheet/60 px-3 text-[0.8125rem] transition-colors hover:bg-sheet";
/** Where a fact comes from. With a quote it opens, so the sentence can be checked. */
function SourceChip({ source, open }: { source: Source; open: boolean }) {
  const name = <><FileText className="size-3.5 shrink-0 text-soft" aria-hidden /><span className="truncate">{source.name}</span></>;
  if (!source.quote) return open ? <Link href={`/app/library?file=${source.fileId}`} className={chip}>{name}</Link> : <span className={chip}>{name}</span>;
  return (
    <Popover>
      <PopoverTrigger className={chip}>{name}</PopoverTrigger>
      <PopoverContent align="start" className="w-80 rounded-2xl p-4">
        <PopoverTitle className="text-sm font-medium">{source.name}</PopoverTitle>
        <blockquote className="border-l-2 border-ring pl-3 text-[0.8125rem] leading-relaxed text-soft">{source.quote}</blockquote>
        {open && <Link href={`/app/library?file=${source.fileId}`} className="ring-focus w-fit rounded-sm text-[0.8125rem] font-medium underline underline-offset-4">Open the file</Link>}
      </PopoverContent>
    </Popover>
  );
}

function Act({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} onClick={onClick} className={cn("ring-focus grid size-8 place-items-center rounded-full transition-colors hover:bg-well hover:text-ink [&_svg]:size-4", on ? "bg-well text-ink" : "text-soft")}>{children}</button>;
}

function Actions({ message, chatId, onAgain }: { message: MessageView; chatId: string; onAgain?: () => void }) {
  const [rate] = api.useRateMutation();
  const [copied, setCopied] = useState(false);
  const { on, say, hush } = useSpeak();
  const { nameOf } = useModels();
  const vote = (n: number) => act(rate({ chatId, id: message.id, feedback: message.feedback === n ? 0 : n }));
  return (
    <div data-no-print className="mt-2.5 -ml-2 flex flex-wrap items-center gap-0.5">
      <Act label={copied ? "Copied" : "Copy the answer"} onClick={async () => {
        try {
          await navigator.clipboard.writeText(bare(message.text));
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          toast.error("The browser did not allow copying.");
        }
      }}>{copied ? <Check className="text-good" /> : <Copy />}</Act>
      <Act label="Good answer" on={message.feedback === 1} onClick={() => vote(1)}><ThumbsUp className={message.feedback === 1 ? "fill-current" : ""} /></Act>
      <Act label="Bad answer" on={message.feedback === -1} onClick={() => vote(-1)}><ThumbsDown className={message.feedback === -1 ? "fill-current" : ""} /></Act>
      <Act label={on ? "Stop reading" : "Read it aloud"} on={on} onClick={() => (on ? hush() : say(bare(message.text)))}>{on ? <VolumeX /> : <Volume2 />}</Act>
      {onAgain && <Act label="Answer again" onClick={onAgain}><RotateCw /></Act>}
      <span className="figure ml-2 text-xs text-soft">{nameOf(message.model)}, {plural(message.credits, "credit")}{message.tokens ? `, ${count(message.tokens)} tokens` : ""}</span>
    </div>
  );
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <motion.article initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }} className="flex gap-3.5">
    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-sheet shadow-sm max-sm:hidden"><LogoMark className="size-5" /></span>
    <div className="min-w-0 flex-1">{children}</div>
  </motion.article>
);

export function Question({ text, files }: { text: string; files: FileRef[] }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 32 }} className="ml-auto grid w-fit max-w-[min(86%,38rem)] origin-bottom-right justify-items-end gap-1.5">
      {files.map((f) => <span key={f.id} className="flex max-w-full items-center gap-2 rounded-full bg-well px-3 py-1.5 text-[0.8125rem]"><FileText className="size-3.5 shrink-0 text-soft" aria-hidden /><span className="truncate font-medium">{f.name}</span><span className="truncate text-soft max-sm:hidden">{f.note}</span></span>)}
      <p className="rounded-3xl rounded-br-lg bg-brand px-4 py-2.5 text-[0.9375rem] leading-relaxed break-words whitespace-pre-line text-brand-on"><span className="sr-only">You asked: </span>{text}</p>
    </motion.div>
  );
}

/** A finished answer. Without a chat it is a shared one, and can only be read. */
export function Answer({ message, chatId, last, onAgain, onNext }: { message: MessageView; chatId?: string; last?: boolean; onAgain?: () => void; onNext?: (text: string) => void }) {
  const me = useMe();
  const { steps, blocks, sources, next } = message.parts;
  return (
    <Frame>
      {me?.prefs.showSteps !== false && <Steps steps={steps} ms={message.ms} />}
      <Rich text={message.text} />
      {blocks.length > 0 && <div className="mt-4 grid gap-3">{blocks.map((b, i) => <BlockView key={i} block={b} chatId={chatId} />)}</div>}
      {message.state === "STOPPED" && <p className="mt-3 text-[0.8125rem] text-soft">You stopped this answer here.</p>}
      {message.state === "FAILED" && <p className="mt-3 text-[0.8125rem] text-bad-ink">This answer ended too early. Press “Answer again”.</p>}
      {sources.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5"><span className="sr-only">From these files:</span>{sources.map((s) => <SourceChip key={s.fileId + s.quote} source={s} open={!!chatId} />)}</div>}
      {chatId && <Actions message={message} chatId={chatId} onAgain={last ? onAgain : undefined} />}
      {last && onNext && next.length > 0 && (
        <div data-no-print className="mt-4 grid justify-items-start gap-1.5">
          {next.map((n, i) => <motion.button key={n} type="button" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }} onClick={() => onNext(n)} className="ring-focus rounded-2xl border bg-sheet/50 px-3.5 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-sheet">{n}</motion.button>)}
        </div>
      )}
    </Frame>
  );
}
/** The answer that is being written right now. */
export function LiveAnswer({ live }: { live: Live }) {
  return (
    <div aria-live="polite" aria-busy>
      <Frame>
        <Steps steps={live.steps} working={!live.text} />
        {live.text && <Rich text={live.text} writing />}
        {live.blocks.length > 0 && <div className="mt-4 grid gap-3">{live.blocks.map((b, i) => <BlockView key={i} block={b} />)}</div>}
      </Frame>
    </div>
  );
}
