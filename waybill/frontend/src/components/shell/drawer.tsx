"use client";

import Link from "next/link";
import { cn } from "cn";
import { AGENTS, ByAgent } from "@/components/agents/parts";
import { ProposalCard } from "@/components/agents/proposal";
import { Choices, Empty, Load } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useNow } from "@/lib/hooks";
import { pageOfId } from "@/lib/names";
import { ago } from "@/lib/time";
import { showDrawer, useStoreDispatch, useStoreState } from "@/store";
import { api } from "@/store/api";

const COLOR: Record<string, string> = { bad: "bg-bad", warn: "bg-warn", good: "bg-good", ask: "bg-[var(--c1)]" };

/** What waits for an answer, and what happened since this page was opened. */
export function Drawer() {
  const tab = useStoreState((s) => s.ui.drawer);
  const dispatch = useStoreDispatch();
  const close = () => dispatch(showDrawer(""));
  return (
    <Sheet open={tab !== ""} onOpenChange={(o) => !o && close()}>
      <SheetContent className="gap-0 data-[side=right]:w-[min(27rem,100vw)] data-[side=right]:sm:max-w-none">
        <SheetHeader className="px-5 pt-5">
          <SheetTitle className="thin text-2xl">{tab === "news" ? "News" : "Questions for you"}</SheetTitle>
          <SheetDescription className="text-[0.8125rem]">{tab === "news" ? "What happened since you opened this page." : "The agents wait for a yes or no."}</SheetDescription>
          <Choices label="Show" className="mt-3" value={tab || "asks"} onChange={(v) => dispatch(showDrawer(v))} options={[{ value: "asks", label: "Questions" }, { value: "news", label: "News" }]} />
        </SheetHeader>
        <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-6">{tab === "news" ? <News onOpen={close} /> : <Asks onOpen={close} />}</div>
      </SheetContent>
    </Sheet>
  );
}

function Asks({ onOpen }: { onOpen: () => void }) {
  const q = api.useProposalsQuery({ state: "WAITING", size: 40 });
  return (
    <Load q={q} rows={2}>
      {({ proposals, total }) =>
        proposals.length ? (
          <div className="grid gap-6">
            {Object.keys(AGENTS).map((key) => {
              const mine = proposals.filter((p) => p.agent === key);
              return mine.length ? (
                <section key={key} className="rounded-2xl bg-tint p-2.5">
                  <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2.5"><ByAgent agent={key} /><span className="figure text-xs text-soft">{mine.length}</span></h2>
                  <div className="grid gap-2">{mine.map((p) => <ProposalCard key={p.id} proposal={p} compact />)}</div>
                </section>
              ) : null;
            })}
            {total > proposals.length && <Button variant="outline" nativeButton={false} render={<Link href="/app/agents" onClick={onOpen} />}>See all {total}</Button>}
          </div>
        ) : <Empty title="Nothing waits for you">When an agent needs a yes, it shows up here.</Empty>
      }
    </Load>
  );
}

function News({ onOpen }: { onOpen: () => void }) {
  const news = useStoreState((s) => s.ui.news);
  const live = useStoreState((s) => s.ui.live);
  const now = useNow();
  if (!news.length) return <Empty title={live ? "All quiet" : "No live connection"}>{live ? "New cases, messages and deliveries show up here as they happen." : "The page tries to connect again on its own."}</Empty>;
  return (
    <ul className="grid gap-1">
      {news.map((n, i) => {
        const href = n.name.startsWith("message") ? `/app/inbox?t=${n.id}` : pageOfId(n.id);
        const inside = <><span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", COLOR[n.tone ?? ""] ?? "bg-quiet")} /><span className="min-w-0"><span className="block text-[0.8125rem]">{n.text}</span><span className="text-xs text-soft">{n.who && `${n.who}, `}{ago(n.at, Math.max(now, Date.parse(n.at)))}</span></span></>;
        return <li key={`${n.id}${n.at}${i}`}>{href ? <Link href={href} onClick={onOpen} className="ring-focus flex gap-3 rounded-xl p-2.5 hover:bg-muted">{inside}</Link> : <div className="flex gap-3 p-2.5">{inside}</div>}</li>;
      })}
    </ul>
  );
}
