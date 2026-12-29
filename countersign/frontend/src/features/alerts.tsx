"use client";

import { Info, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { Choices, Empty, Load, PageHead, Panel } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { ago } from "@/lib/format";
import { useAlerts, useCan, useSend } from "@/lib/queries";
import type { Alert } from "@/lib/types";

const LEVEL = {
  critical: { name: "Critical", icon: OctagonAlert, look: "text-bad-ink" },
  warning: { name: "Warning", icon: TriangleAlert, look: "text-warn-ink" },
  info: { name: "Good to know", icon: Info, look: "text-soft" },
} as const;

export function AlertsPage() {
  const alerts = useAlerts();
  const [level, setLevel] = useState<"all" | Alert["severity"] | "closed">("all");
  return (
    <>
      <PageHead title="Alerts" note="Problems the agents noticed. An alert closes by itself when the problem is gone." />
      <Load q={alerts}>
        {({ open, closed }) => {
          const shown = level === "closed" ? closed : open.filter((a) => level === "all" || a.severity === level);
          const n = (s: Alert["severity"]) => open.filter((a) => a.severity === s).length;
          return (
            <>
              <Choices className="mb-4" label="Which alerts" value={level} onChange={setLevel} options={[{ value: "all", label: "Open", count: open.length }, { value: "critical", label: "Critical", count: n("critical") }, { value: "warning", label: "Warning", count: n("warning") }, { value: "info", label: "Good to know", count: n("info") }, { value: "closed", label: "Closed", count: closed.length }]} />
              {shown.length === 0 ? <Empty title={level === "closed" ? "No closed alerts" : "No alerts here"}>{level !== "closed" && "Stock, channels and refunds all look fine."}</Empty> : (
                <Panel className="py-1 sm:py-1"><ul>{shown.map((a) => <Line key={a.id} a={a} />)}</ul></Panel>
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}

function Line({ a }: { a: Alert }) {
  const { icon: Icon, name, look } = LEVEL[a.severity];
  const send = useSend();
  const may = useCan("approver");
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b py-4 last:border-0">
      <Icon className={cn("size-5 shrink-0", look)} aria-label={name} />
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{a.title}</p>
        <p className="text-sm text-soft">{a.body} {a.resolved_at ? `Closed ${ago(a.resolved_at)}.` : `Since ${ago(a.created_at)}.`}</p>
      </div>
      <div className="flex gap-2 max-sm:ml-9">
        {a.link && <Button variant="outline" nativeButton={false} render={<Link href={a.link} />}>Look into it</Button>}
        {!a.resolved_at && may && <Button variant="ghost" disabled={send.isPending} onClick={() => send.mutate({ path: `/alerts/${a.id}/resolve` }, { onSuccess: () => toast("Closed. It stays quiet for a week.") })}>Close</Button>}
      </div>
    </li>
  );
}
