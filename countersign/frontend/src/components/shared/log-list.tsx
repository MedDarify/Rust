"use client";

import Link from "next/link";
import { AgentMark, PersonMark } from "@/components/shared/bits";
import { ago } from "@/lib/format";
import { AGENTS } from "@/lib/names";
import type { AgentKind, LogLine } from "@/lib/types";

/** Who did what, newest first. */
export function LogList({ lines, empty = "Nothing has happened yet." }: { lines: LogLine[]; empty?: string }) {
  if (!lines.length) return <p className="text-sm text-soft">{empty}</p>;
  return (
    <ul className="grid">
      {lines.map((l) => {
        const agent = l.actor_kind === "agent" && l.actor in AGENTS ? (l.actor as AgentKind) : null;
        return (
          <li key={l.id} className="flex gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0">
            {agent ? <AgentMark kind={agent} /> : <PersonMark name={l.actor} className="size-7 text-[0.6875rem]" />}
            <div className="min-w-0 flex-1 text-sm">
              <p><span className="font-medium">{agent ? `${AGENTS[agent].name} agent` : l.actor}</span> <span className="text-soft">{l.action}</span></p>
              <p className="break-words">{l.link ? <Link href={l.link} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">{l.detail}</Link> : l.detail}</p>
            </div>
            <time dateTime={l.created_at} className="shrink-0 text-xs text-soft">{ago(l.created_at)}</time>
          </li>
        );
      })}
    </ul>
  );
}
