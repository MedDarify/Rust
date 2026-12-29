"use client";

import { ArrowDown, ArrowUp, Check, GripVertical, Heading1, Heading2, List, ListTodo, type LucideIcon, MessageSquareQuote, Pilcrow, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { cn } from "cn";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { DocBlock, DocBlockType, Suggestion } from "@/gen/views";
import { compare, fromPaste, join, makeBlock, move, split, typed } from "@/lib/blocks";

const TYPES: { type: DocBlockType; name: string; icon: LucideIcon }[] = [{ type: "text", name: "Text", icon: Pilcrow }, { type: "title", name: "Title", icon: Heading1 }, { type: "heading", name: "Heading", icon: Heading2 }, { type: "bullet", name: "Point", icon: List }, { type: "todo", name: "To do", icon: ListTodo }, { type: "note", name: "Note", icon: MessageSquareQuote }];
const LOOK: Record<DocBlockType, string> = {
  title: "display text-[1.75rem] sm:text-[2rem]",
  heading: "pt-3 text-lg font-semibold tracking-tight",
  text: "leading-relaxed",
  bullet: "leading-relaxed",
  todo: "leading-relaxed",
  note: "text-[0.9375rem] leading-relaxed",
};
const HINT: Record<DocBlockType, string> = { title: "Title", heading: "Heading", text: "Write, or start with # - [] >", bullet: "Point", todo: "To do", note: "Note" };

export type Change = Suggestion["changes"][number];
type Props = { blocks: DocBlock[]; onChange: (b: DocBlock[]) => void; changes: Change[]; onDecide: (c: Change, yes: boolean) => void; picked: string | null; onPick: (id: string | null) => void };

/** Every part of the text is a box of its own. That is what lets a change be proposed for one of them. */
export function Editor({ blocks, onChange, changes, onDecide, picked, onPick }: Props) {
  const boxes = useRef(new Map<string, HTMLTextAreaElement>());
  const goal = useRef<{ id: string; at: number } | null>(null);
  useLayoutEffect(() => {
    if (!goal.current) return;
    const el = boxes.current.get(goal.current.id);
    el?.focus();
    el?.setSelectionRange(goal.current.at, goal.current.at);
    goal.current = null;
  });
  const go = (id: string | undefined, at = 0) => {
    const el = id && boxes.current.get(id);
    if (!el) return false;
    el.focus();
    el.setSelectionRange(at, at);
    return true;
  };
  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>, b: DocBlock, i: number) => {
    const { selectionStart: at, selectionEnd: to, value } = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const next = split(blocks.with(i, { ...b, text: value.slice(0, at) + value.slice(to) }), b.id, at);
      goal.current = { id: next.focus, at: 0 };
      onChange(next.blocks);
    } else if (e.key === "Backspace" && at === 0 && to === 0) {
      const next = join(blocks, b.id);
      if (!next) return;
      e.preventDefault();
      goal.current = { id: next.focus, at: next.at };
      onChange(next.blocks);
    } else if (e.key === "ArrowUp" && at === 0 && to === 0) {
      if (go(blocks[i - 1]?.id, blocks[i - 1]?.text.length)) e.preventDefault();
    } else if (e.key === "ArrowDown" && at === value.length) {
      if (go(blocks[i + 1]?.id)) e.preventDefault();
    } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      goal.current = { id: b.id, at };
      onChange(move(blocks, b.id, e.key === "ArrowUp" ? -1 : 1));
    }
  };
  return (
    <div className="grid gap-1">
      {blocks.map((b, i) => {
        const change = changes.find((c) => c.id === b.id);
        return (
          <motion.div key={b.id} layout="position" transition={{ type: "spring", stiffness: 500, damping: 40 }} className={cn("group relative -mx-2 rounded-xl px-2 transition-colors", picked === b.id && "bg-tint", b.type === "note" && "my-1 bg-well py-2")}>
            <DropdownMenu>
              <DropdownMenuTrigger data-no-print className="ring-focus absolute top-1 -left-7 grid size-7 place-items-center rounded-lg text-soft opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-well aria-expanded:opacity-100 max-sm:hidden"><GripVertical className="size-4" /><span className="sr-only">Change this part</span></DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-44 rounded-xl p-1">
                {TYPES.map((t) => <DropdownMenuItem key={t.type} onClick={() => onChange(blocks.with(i, { id: b.id, type: t.type, text: b.text, ...(t.type === "todo" && { done: !!b.done }) }))}><t.icon />{t.name}{b.type === t.type && <Check className="ml-auto" />}</DropdownMenuItem>)}
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!i} onClick={() => onChange(move(blocks, b.id, -1))}><ArrowUp />Move up</DropdownMenuItem>
                <DropdownMenuItem disabled={i === blocks.length - 1} onClick={() => onChange(move(blocks, b.id, 1))}><ArrowDown />Move down</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => onChange(blocks.length > 1 ? blocks.toSpliced(i, 1) : [makeBlock("text")])}><Trash2 />Remove</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="flex gap-3">
              {b.type === "bullet" && <span aria-hidden className="mt-[0.95em] size-1.5 shrink-0 rounded-full bg-soft" />}
              {b.type === "todo" && (
                <button type="button" role="checkbox" aria-checked={!!b.done} aria-label={b.text || "To do"} onClick={() => onChange(blocks.with(i, { ...b, done: !b.done }))} className={cn("ring-focus mt-2 grid size-5 shrink-0 place-items-center rounded-md border transition-colors", b.done ? "border-transparent bg-brand text-brand-on" : "border-input")}>
                  <svg viewBox="0 0 12 12" className="size-3" aria-hidden><motion.path d="M2 6.5 4.8 9.2 10 3.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: b.done ? 1 : 0, opacity: b.done ? 1 : 0 }} transition={{ duration: 0.22 }} /></svg>
                </button>
              )}
              <textarea
                ref={(el) => {
                  if (el) boxes.current.set(b.id, el);
                  else boxes.current.delete(b.id);
                }}
                rows={1}
                aria-label={HINT[b.type]}
                placeholder={blocks.length === 1 || b.type !== "text" ? HINT[b.type] : ""}
                value={b.text}
                onChange={(e) => onChange(blocks.with(i, typed(b, e.target.value)))}
                onKeyDown={(e) => key(e, b, i)}
                onFocus={() => onPick(b.id)}
                onPaste={(e) => {
                  const text = e.clipboardData.getData("text/plain");
                  if (!text.trim().includes("\n")) return;
                  e.preventDefault();
                  const more = fromPaste(text);
                  goal.current = { id: more.at(-1)!.id, at: more.at(-1)!.text.length };
                  onChange(b.text ? blocks.toSpliced(i + 1, 0, ...more) : blocks.toSpliced(i, 1, ...more));
                }}
                className={cn("field-sizing-content min-h-[1.5em] w-full resize-none bg-transparent py-1 outline-none placeholder:text-soft/70", LOOK[b.type], b.done && "text-soft line-through")}
              />
            </div>
            <AnimatePresence>
              {change && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="mb-2 rounded-xl border bg-sheet p-3 text-[0.9375rem] leading-relaxed">
                    <p>{compare(change.before, change.after).map((x, k) => (x.kind === "same" ? <span key={k}>{x.text}</span> : x.kind === "new" ? <ins key={k} className="rounded-sm bg-good-soft text-good no-underline">{x.text}</ins> : <del key={k} className="rounded-sm bg-bad-soft text-bad-ink">{x.text}</del>))}</p>
                    <div className="mt-2.5 flex gap-1.5"><Button size="sm" onClick={() => onDecide(change, true)}><Check />Take it</Button><Button size="sm" variant="ghost" onClick={() => onDecide(change, false)}><X />Leave it</Button></div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
      <button type="button" data-no-print onClick={() => {
        const last = blocks.at(-1);
        if (last && !last.text) return void go(last.id);
        const b = makeBlock("text");
        goal.current = { id: b.id, at: 0 };
        onChange([...blocks, b]);
      }} className="h-16 cursor-text! rounded-xl text-left text-sm text-transparent outline-none hover:text-soft/70 focus-visible:text-soft">Go on writing</button>
    </div>
  );
}
