"use client";

import { Check } from "lucide-react";
import { cn } from "cn";
import { Card, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import type { PlanId } from "@/gen/views";
import { act } from "@/lib/act";
import { count, percent } from "@/lib/format";
import { useMe, useOwner } from "@/lib/hooks";
import { PLANS } from "@/lib/names";
import { addDays, today } from "@/lib/time";
import { api } from "@/store/api";
import { Reader } from "./shop";

export function PlanSettings() {
  const me = useMe();
  const owner = useOwner();
  const to = today();
  const used = api.useResultsQuery({ from: addDays(to, -29), to }).data?.now.talks ?? 0;
  const members = api.useMembersQuery().data?.filter((m) => m.active).length ?? 0;
  const [change, { isLoading }] = api.useChangeShopMutation();
  if (!me) return null;
  const now = PLANS[me.shop.plan];
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        {(Object.keys(PLANS) as PlanId[]).map((id) => {
          const p = PLANS[id];
          const here = id === me.shop.plan;
          return (
            <Card key={id} night={here} title={p.name} note={p.about} action={here && <Tag className="bg-lamp text-[#3a2c05]">Your plan</Tag>}>
              <p><span className="display figure text-[2rem]">${p.price}</span><span className={cn("text-sm", here ? "text-pine-soft" : "text-soft")}> a month</span></p>
              <ul className="grid gap-2 text-sm">{[`${count(p.talks)} conversations a month`, p.members === 1 ? "One sign-in" : `${p.members} sign-ins`, "All six helpers", "Every channel, day and night"].map((x) => <li key={x} className="flex items-center gap-2"><Check aria-hidden className={cn("size-4", here ? "text-lamp" : "text-moss")} />{x}</li>)}</ul>
              {!here && owner && <Button variant="outline" className="mt-auto" disabled={isLoading} onClick={() => void act(change({ plan: id }), `You are on the ${p.name} plan now`)}>Change to {p.name}</Button>}
            </Card>
          );
        })}
      </div>
      <Card title="Used in the last 30 days" note="This is a demo: there is no payment, and nothing stops at the limit.">
        {[["Conversations", used, now.talks], ["Sign-ins", members, now.members]].map(([name, n, of]) => (
          <div key={name} className="grid gap-1.5 text-sm"><span className="flex justify-between"><span>{name}</span><span className="figure text-soft"><span className="font-medium text-ink">{count(Number(n))}</span> of {count(Number(of))}</span></span><span aria-hidden className="h-2 overflow-hidden rounded-full bg-well"><span className={cn("block h-full rounded-full", Number(n) > Number(of) ? "bg-bad" : "bg-moss")} style={{ width: percent(Math.min(Number(n), Number(of)), Number(of)) }} /></span></div>
        ))}
        {!owner && <Reader />}
      </Card>
    </>
  );
}
