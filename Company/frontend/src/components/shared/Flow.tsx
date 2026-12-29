import { cn } from "@/lib/utils";
import { formatNumber, plural } from "@/utils/format";

export interface FlowCounts {
  todo: number;
  working: number;
  done: number;
}

const PARTS = [
  { key: "todo", label: "To do", mini: "bg-chart-idle", look: "bg-card ring-1 ring-input ring-inset" },
  { key: "working", label: "In progress", mini: "bg-work", look: "bg-work text-work-foreground" },
  { key: "done", label: "Done", mini: "bg-chart-1", look: "bg-brand text-brand-foreground" },
] as const;

/** Work on its way: light waits, black is being done, green is done. Wider means more. */
export function Flow({ counts, doneLabel = "Done", className }: { counts: FlowCounts; doneLabel?: string; className?: string }) {
  const total = counts.todo + counts.working + counts.done || 1;
  return (
    <dl className={cn("flex flex-col gap-1.5 sm:flex-row", className)}>
      {PARTS.map(({ key, label, look }) => (
        <div
          key={key}
          // Even an empty part stays wide enough to read.
          style={{ flexGrow: Math.max(counts[key] / total, 0.2), flexBasis: 0 }}
          className={cn("flex min-h-16 items-center justify-between gap-4 rounded-full px-7 transition-[flex-grow] duration-500 sm:min-h-20", look)}
        >
          <dt className="text-sm font-medium whitespace-nowrap">{key === "done" ? doneLabel : label}</dt>
          <dd className="font-display text-3xl leading-none font-medium tracking-tight tabular-nums sm:text-4xl">
            {formatNumber(counts[key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The same thing as a thin line, for rows and small cards. */
export function FlowLine({ counts, className }: { counts: FlowCounts; className?: string }) {
  const empty = counts.todo + counts.working + counts.done === 0;
  return (
    <span
      role="img"
      aria-label={empty ? "No tasks" : `${counts.todo} to do, ${counts.working} in progress, ${plural(counts.done, "task")} done`}
      className={cn("flex h-2.5 w-full gap-0.5", className)}
    >
      {empty ? (
        <span className="flex-1 rounded-full border border-dashed border-input" />
      ) : (
        PARTS.map(
          ({ key, mini }) =>
            counts[key] > 0 && (
              <span key={key} className={cn("min-w-2.5 rounded-full", mini)} style={{ flexGrow: counts[key], flexBasis: 0 }} />
            ),
        )
      )}
    </span>
  );
}

/** What the colors of a line mean. */
export function FlowKey({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {PARTS.map(({ key, label, mini }) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2.5 rounded-full", mini)} />
          {label}
        </li>
      ))}
    </ul>
  );
}
