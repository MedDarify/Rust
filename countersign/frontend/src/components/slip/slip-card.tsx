"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ago } from "@/lib/format";
import { AGENTS } from "@/lib/names";
import { useCan, useMe } from "@/lib/queries";
import type { Slip } from "@/lib/types";
import { amountOf, SIGN, SlipMark, SlipState } from "./parts";
import { useSign } from "./use-sign";

/** A slip that can be signed on the spot. The name is written where the amount stood. */
export function SlipCard({ slip }: { slip: Slip }) {
  const sign = useSign();
  const me = useMe().data;
  const may = useCan("approver");
  const [signed, setSigned] = useState(false);
  return (
    <article className="rounded-lg bg-muted p-3.5">
      <div className="flex items-start gap-3">
        <SlipMark slip={slip} className="size-11 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-xs text-soft">{AGENTS[slip.agent].name} agent, {ago(slip.created_at)}</p>
            <SlipState slip={slip} />
          </div>
          <h3 className="mt-0.5 leading-snug font-semibold">{slip.title}</h3>
        </div>
      </div>
      <p className="mt-2 text-sm text-soft">{slip.summary}</p>
      <div className="mt-3 flex min-h-8 items-center gap-2">
        <span className="min-w-0 flex-1 text-sm">
          {signed ? <span className="write block truncate pr-4 font-pen text-[2rem] leading-8 text-pen">{me?.user.name}</span> : <span className="figure font-medium">{amountOf(slip)}</span>}
        </span>
        <Button variant="outline" nativeButton={false} render={<Link href={`/app/approvals?slip=${slip.id}`} aria-label={`Review ${slip.title}`} />}>Review</Button>
        {may && (
          <Button
            disabled={signed}
            className={cn(signed && "disabled:opacity-100")}
            onClick={() => {
              setSigned(true);
              sign.mutate({ slip }, { onError: () => setSigned(false) });
            }}
          >
            {signed ? "Signed" : SIGN[slip.kind]}
          </Button>
        )}
      </div>
    </article>
  );
}
