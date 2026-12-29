"use client";

import { ArrowRight, CircleCheck, Dot, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { AgentMark, Load, Panel } from "@/components/shared/bits";
import { clock, longDay, today } from "@/lib/time";
import { api } from "@/store/api";

const ICON = { good: [CircleCheck, "text-good"], warn: [TriangleAlert, "text-warn"], plain: [Dot, "text-soft"] } as const;

export function BriefPage() {
  const q = api.useBriefQuery();
  return (
    <Load q={q}>
      {(b) => (
        <div className="mx-auto max-w-4xl">
          <header className="deep rounded-2xl p-6 sm:p-10"><p className="text-sm text-white/85">{longDay(today())}, {clock(b.at)}</p><h1 className="wide mt-3 max-w-[24ch] text-3xl font-semibold sm:text-4xl">{b.headline}</h1></header>
          <div className="mt-4 grid gap-4 lg:mt-5 lg:gap-5">
            <Panel>
              <ul>{b.lines.map((l) => { const [Icon, color] = ICON[l.tone]; return (
                <li key={l.title} className="relative flex items-start gap-3.5 border-b py-4 first:pt-0 last:border-0 last:pb-0"><Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden /><div className="min-w-0 flex-1"><h2 className="font-semibold"><Link href={l.href} className="ring-focus rounded-sm after:absolute after:inset-0">{l.title}</Link></h2><p className="mt-0.5 text-sm leading-relaxed text-soft">{l.text}</p></div><ArrowRight className="mt-1 size-4 shrink-0 text-soft" aria-hidden /></li>
              ); })}</ul>
            </Panel>
            {b.waiting.length > 0 && (
              <Panel title="Waiting for a decision" note={`${b.total} in total, the most urgent first`}>
                <ul>{b.waiting.map((s) => <li key={s.id} className="relative flex items-center gap-3.5 border-b py-3.5 text-sm first:pt-0 last:border-0 last:pb-0"><AgentMark kind={s.agent} /><div className="min-w-0 flex-1"><p className="font-medium"><Link href={`/app/agents/${s.id}`} className="ring-focus rounded-sm after:absolute after:inset-0">{s.title}</Link></p><p className="truncate text-soft">{s.summary}</p></div>{s.decideBy && <span className="shrink-0 text-xs text-soft">by {clock(s.decideBy)}</span>}</li>)}</ul>
              </Panel>
            )}
          </div>
        </div>
      )}
    </Load>
  );
}
