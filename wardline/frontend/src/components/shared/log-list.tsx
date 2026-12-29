"use client";

import { AgentMark, PersonMark } from "@/components/shared/bits";
import { AGENTS } from "@/lib/names";
import { ago } from "@/lib/time";
import type { LogLine } from "@/lib/types";

/** Who did what, newest first. When a person approved an agent's suggestion, both are named. */
export function LogList({ lines, empty = "Nothing has happened yet." }: { lines: LogLine[]; empty?: string }) {
  if (!lines.length) return <p className="text-sm text-soft">{empty}</p>;
  return (
    <ul>
      {lines.map((l) => (
        <li key={l.id} className="flex gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0">
          {l.agent ? <AgentMark kind={l.agent} /> : <PersonMark name={l.actor} />}
          <div className="min-w-0 flex-1 text-sm">
            <p><span className="font-medium">{l.actor}</span> <span className="text-soft">{l.action.charAt(0).toLowerCase() + l.action.slice(1)}{l.agent ? ` of the ${AGENTS[l.agent].name.toLowerCase()} agent` : ""}</span></p>
            <p className="break-words">{l.detail}</p>
          </div>
          <time dateTime={l.at} className="shrink-0 text-xs text-soft">{ago(l.at)}</time>
        </li>
      ))}
    </ul>
  );
}
