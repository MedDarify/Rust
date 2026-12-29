import { Plus } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { FlowLine, type FlowCounts } from "./Flow";

/** A building, department or company as a tile: name on top, its numbers and its work below. */
export function PlaceCard({
  name,
  href,
  detail,
  menu,
  numbers,
  counts,
  footer,
}: {
  name: string;
  /** Makes the whole tile a link. */
  href?: string;
  detail?: React.ReactNode;
  menu?: React.ReactNode;
  numbers: Array<{ value: number; label: string }>;
  counts?: FlowCounts;
  footer?: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "relative flex min-h-64 flex-col justify-between gap-8 rounded-2xl bg-card p-5 sm:p-6",
        href && "transition-shadow hover:ring-2 hover:ring-foreground has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring",
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 font-display text-2xl leading-tight font-medium tracking-tight wrap-break-word">
            {href ? (
              <Link href={href} className="outline-none after:absolute after:inset-0 after:rounded-2xl">
                {name}
              </Link>
            ) : (
              name
            )}
          </h2>
          {menu && <div className="relative -mt-1 -mr-2 shrink-0">{menu}</div>}
        </div>
        {detail && <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{detail}</p>}
      </div>
      <div className="flex flex-col gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {numbers.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-muted-foreground">{label}</dt>
              <dd className="font-display text-4xl leading-none font-medium tracking-tight tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {counts && <FlowLine counts={counts} />}
        {footer && <div className="relative">{footer}</div>}
      </div>
    </li>
  );
}

export function PlaceGrid({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ul aria-label={label} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </ul>
  );
}

/** The empty place at the end of the grid, which is also the way to fill it. */
export function AddPlace({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <li className="flex">
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-32 flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-input text-sm font-medium outline-none transition-colors hover:border-foreground hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span aria-hidden className="grid size-11 place-items-center rounded-full bg-brand text-brand-foreground">
          <Plus className="size-5" />
        </span>
        {children}
      </button>
    </li>
  );
}
