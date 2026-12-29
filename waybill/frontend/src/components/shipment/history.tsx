import { cn } from "cn";
import { Orb } from "@/components/art/logo";
import { when } from "@/lib/time";
import type { Happening } from "@/lib/types";

const BAD = /LATE|WARM|JAM|CANCEL|OPENED/;
const GOOD = /DELIVERED|SAFE|RESOLVED/;
/** What happened, newest first. Things agents did carry their sign. */
export function History({ items, className }: { items: Happening[]; className?: string }) {
  if (!items.length) return <p className="text-[0.8125rem] text-soft">Nothing happened yet.</p>;
  return (
    <ol className={cn("grid", className)}>
      {items.map((h, i) => (
        <li key={`${h.at}${h.title}${i}`} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span aria-hidden className="absolute top-6 bottom-0 left-2.5 w-px bg-quiet" />}
          <span className="relative grid size-5.5 shrink-0 place-items-center">{h.agent ? <Orb className="size-5.5" /> : <span aria-hidden className={cn("size-2.5 rounded-full", BAD.test(h.kind) ? "bg-bad" : GOOD.test(h.kind) ? "bg-good" : "bg-ink")} />}</span>
          <div className="min-w-0 flex-1 text-[0.8125rem]">
            <p className="flex justify-between gap-3"><span className="font-medium">{h.title}</span><time dateTime={h.at} className="figure shrink-0 text-xs text-soft">{when(h.at)}</time></p>
            {h.note && <p className="mt-0.5 break-words whitespace-pre-line text-soft">{h.note}</p>}
            {h.who && <p className="mt-0.5 text-xs text-soft">{h.who}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
