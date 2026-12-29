"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Empty, Load, Panel, Person, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { km, share } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { when } from "@/lib/time";
import type { Candidate } from "@/lib/types";
import { api } from "@/store/api";

/** Who could take this load, best first, and why. */
export function Candidates({ id, onDone, most = 4 }: { id: string; onDone?: () => void; most?: number }) {
  const q = api.useCandidatesQuery(id);
  const can = useCan();
  const [all, setAll] = useState(false);
  const [assign, { isLoading }] = api.useAssignMutation();
  const give = async (c: Candidate) => (await act(assign({ id, driverId: c.driverId }), `${c.driver} takes ${id}`)) && onDone?.();
  return (
    <Load q={q} rows={1}>
      {({ candidates }) => {
        if (!candidates.length) return <Empty title="Nobody can take it">Move the pickup, or wait until a driver is free again.</Empty>;
        return (
          <>
            <ol className="grid gap-1.5">
              {candidates.slice(0, all ? 20 : most).map((c) => (
                <li key={c.driverId} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-sheet p-3 text-[0.8125rem]">
                  <Person name={c.driver} sub={`${c.vehicle} in ${c.city}, free ${when(c.freeAt)}`} className="w-60 max-sm:w-full" />
                  <p className="min-w-40 flex-1 text-soft">{c.fits ? c.why.slice(0, 3).join(". ") : c.but}</p>
                  <span className="figure text-xs text-soft">{km(c.awayKm)} away, {share(c.onTime)} on time</span>
                  {c.fits ? <Tag tone={c.score >= 80 ? "lime" : "plain"} className="figure">Fits {c.score} of 100</Tag> : <Tag tone="warn">Does not fit</Tag>}
                  {can("load") && <Button size="sm" variant={c.fits ? "dark" : "outline"} disabled={isLoading || !c.fits} onClick={() => give(c)}><Check />Give the load</Button>}
                </li>
              ))}
            </ol>
            {candidates.length > most && !all && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(true)}>Show more drivers</Button>}
          </>
        );
      }}
    </Load>
  );
}
export const AssignPanel = ({ id }: { id: string }) => <Panel tone="agent" title="Who takes this load?" note="Best first: way to the pickup, driving hours left and how often they arrive in time."><Candidates id={id} /></Panel>;
