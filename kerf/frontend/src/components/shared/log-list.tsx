"use client";

import { AgentMark, PersonMark } from "@/components/shared/bits";
import { agentOf } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Activity } from "@/lib/types";

/** "IN-3317 passed" starts with a number, "Shipped SO-5495" does not. */
const NUMBER = /^[A-Z]+-\d/;
/** Who did what, newest first. When a person approved an agent's suggestion, both are named. */
export function LogList({ lines, empty = "Nothing has happened yet." }: { lines: Activity[]; empty?: string }) {
  if (!lines.length) return <p className="text-sm text-soft">{empty}</p>;
  return (
    <ul>
      {lines.map((l) => (
        <li key={l.id} className="flex gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0">
          {l.agent ? <AgentMark kind={l.agent} /> : <PersonMark name={l.actor} />}
          <div className="min-w-0 flex-1 text-sm">
            <p><span className="font-medium">{l.actor}</span>{NUMBER.test(l.action) ? ":" : ""} <span className="text-soft">{NUMBER.test(l.action) ? l.action : l.action.charAt(0).toLowerCase() + l.action.slice(1)}{l.agent ? ` of the ${agentOf(l.agent).name.toLowerCase()} agent` : ""}</span></p>
            <p className="break-words">{l.detail}</p>
          </div>
          <time dateTime={l.at} className="shrink-0 text-xs text-soft">{ago(l.at)}</time>
        </li>
      ))}
    </ul>
  );
}
