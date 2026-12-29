"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { share, usdShort } from "@/lib/format";

export type Branch = { id: string; name: string; note?: string; cents: number; tone?: "good" | "bad" | "warn" | "info"; href?: string; children?: Branch[] };
const TONE = { good: "var(--c1)", bad: "var(--bad)", warn: "var(--warn)", info: "var(--info)" };

/** Takes a sum apart, step by step. Pick a branch to see what it is made of. The stitches join what you picked. */
export function MoneyTree({ root, start }: { root: Branch; start: string[] }) {
  const [picked, setPicked] = useState(start);
  const levels: Branch[][] = [[root]];
  for (const id of [root.id, ...picked]) {
    const kids = levels[levels.length - 1].find((b) => b.id === id)?.children;
    if (!kids?.length) break;
    levels.push(kids);
  }
  const box = (b: Branch, depth: number, all: number) => <Box b={b} depth={depth} all={all} on={depth === 0 || picked[depth - 1] === b.id} onPick={() => setPicked([...picked.slice(0, depth - 1), b.id])} />;
  // On a phone the parts stand below the box they belong to.
  const below = (b: Branch, depth: number, all: number): React.ReactNode => (
    <li key={b.id}>
      {box(b, depth, all)}
      {(depth === 0 || picked[depth - 1] === b.id) && !!b.children?.length && (
        <ul className="relative mt-2 grid gap-2 pl-4"><span aria-hidden className="stitch-down absolute top-0 bottom-0 left-1 w-0.5 text-green" />{b.children.map((c) => below(c, depth + 1, b.cents))}</ul>
      )}
    </li>
  );
  return (
    <>
      <ul className="sm:hidden">{below(root, 0, root.cents)}</ul>
      <div className="-mx-1 overflow-x-auto px-1 pb-1 max-sm:hidden">
        <ol className="flex min-w-fit items-start gap-8">
          {levels.map((branches, depth) => {
            const all = depth ? levels[depth - 1].find((b) => b.id === (depth === 1 ? root.id : picked[depth - 2]))!.cents : root.cents;
            const parent = depth > 1 ? levels[depth - 1].findIndex((b) => b.id === picked[depth - 2]) : 0;
            return (
              <li key={depth} className="relative max-w-72 min-w-52 flex-1">
                {depth > 0 && <Joins from={parent} to={branches.findIndex((b) => b.id === picked[depth - 1])} many={branches.length} />}
                <ul className="grid gap-2">{branches.map((b) => <li key={b.id}>{box(b, depth, all)}</li>)}</ul>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}

/** One sum and its share of the box before it. It opens its parts, leads to the claims, or only stands there. */
function Box({ b, depth, all, on, onPick }: { b: Branch; depth: number; all: number; on: boolean; onPick: () => void }) {
  const opens = !!b.children?.length;
  const part = b.cents / (all || 1);
  const inside = (
    <>
      <span className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate text-sm">{b.name}</span>{opens && depth > 0 && <ChevronRight aria-hidden className={cn("size-3.5 shrink-0 self-center text-soft transition-transform", on && "max-sm:rotate-90")} />}</span>
      <span className="mt-0.5 flex items-baseline justify-between gap-2"><span className="numeral text-xl leading-7">{usdShort(b.cents)}</span><span className="figure text-xs text-soft">{b.note ?? (depth ? share(part) : "")}</span></span>
      <span aria-hidden className="mt-1.5 block h-1 rounded-sm bg-well"><span className="block h-full rounded-sm" style={{ width: `${Math.max(1, part * 100)}%`, background: b.tone ? TONE[b.tone] : "var(--ink)" }} /></span>
    </>
  );
  const look = cn("ring-focus relative block h-21 w-full rounded-lg border bg-sheet px-3 pt-2.5 pb-3 text-left", on && depth ? "border-green" : "border-line", (opens || b.href) && depth && "hover:bg-muted");
  if (depth && opens) return <button type="button" aria-expanded={on} className={look} onClick={onPick}>{inside}</button>;
  return depth && b.href ? <Link href={b.href} className={look}>{inside}</Link> : <div className={look}>{inside}</div>;
}

const STEP = 5.75;
const MIDDLE = 2.625;
/** Quiet stitches from the opened box to all its parts, and green ones to the part you picked. */
function Joins({ from, to, many }: { from: number; to: number; many: number }) {
  const at = (row: number) => `${row * STEP + MIDDLE}rem`;
  const down = (a: number, b: number) => ({ top: at(Math.min(a, b)), height: `${Math.abs(a - b) * STEP}rem` });
  return (
    <span aria-hidden>
      <span className="absolute -left-4 w-0.5 stitch-down text-quiet" style={down(Math.min(from, 0), Math.max(from, many - 1))} />
      {Array.from({ length: many }, (_, i) => <span key={i} className={cn("stitch absolute -left-4 h-0.5 w-4", i === to ? "text-green" : "text-quiet")} style={{ top: at(i) }} />)}
      <span className="stitch absolute -left-8 h-0.5 w-4 text-green" style={{ top: at(from) }} />
      {to >= 0 && <span className="stitch-down absolute -left-4 w-0.5 text-green" style={down(from, to)} />}
    </span>
  );
}
