"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ChannelIcon, Delta, Load, PageHead, Panel, Tag } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { ago, num, usdRound } from "@/lib/format";
import { CHANNELS, type Tone } from "@/lib/names";
import { useCan, useChannels, useSend } from "@/lib/queries";
import type { Channel } from "@/lib/types";

export const LINK: Record<Channel["status"], { label: string; tone: Tone }> = { connected: { label: "On", tone: "good" }, error: { label: "Problem", tone: "bad" }, disconnected: { label: "Off", tone: "plain" } };
export const feeOf = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

export function ChannelsPage() {
  const q = useChannels();
  const send = useSend<Channel>();
  const may = useCan("admin");
  return (
    <>
      <PageHead title="Channels" note="Where you sell. There is no live link to a marketplace in this version, so a sync only runs your own checks again." />
      <Load q={q}>
        {({ channels, available }) => {
          const most = Math.max(1, ...channels.map((c) => c.stats.revenue_cents));
          return (
            <div className="grid gap-4">
              <ul className="overflow-hidden rounded-xl bg-sheet lift">
                {channels.map(({ channel: c, stats: s }) => {
                  return (
                    <li key={c.id} className="relative grid items-center gap-x-6 gap-y-3 border-b p-4 last:border-0 hover:bg-muted sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_9rem]">
                      <div className="flex items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary"><ChannelIcon kind={c.kind} className="size-5.5" /></span>
                        <div className="min-w-0"><h2 className="flex items-center gap-2 font-semibold"><Link href={`/app/channels/${c.id}`} className="outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{c.name}</Link><Tag tone={LINK[c.status].tone}>{LINK[c.status].label}</Tag></h2><p className="text-sm text-soft">{c.error ?? CHANNELS[c.kind].about}</p></div>
                      </div>
                      <div>
                        <div className="flex items-baseline justify-between gap-3"><span className="figure text-lg font-medium">{usdRound(s.revenue_cents)}</span><Delta value={s.change} note="on the 30 days before" /></div>
                        <div aria-hidden className="mt-1.5 h-2 rounded-sm bg-muted"><div className="h-full rounded-sm bg-[var(--stock)]" style={{ width: `${(s.revenue_cents / most) * 100}%` }} /></div>
                      </div>
                      <p className="text-sm text-soft md:text-right">{num(s.orders)} orders, {feeOf(c.fee_bps)} fee<span className="block text-xs">{c.last_sync_at ? `Synced ${ago(c.last_sync_at)}` : "Not synced yet"}</span></p>
                    </li>
                  );
                })}
                {channels.length === 0 && <li className="p-8 text-center text-sm text-soft">No channels yet. Add one below.</li>}
              </ul>
              {available.length > 0 && (
                <Panel title="Add a channel" note="Starts with that channel's usual fee. You can change it.">
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {available.map((c) => <li key={c.kind} className="flex items-center gap-3 rounded-lg border p-3"><ChannelIcon kind={c.kind} className="size-5 text-soft" /><span className="min-w-0 flex-1"><span className="block font-medium">{c.name}</span><span className="text-xs text-soft">{CHANNELS[c.kind].about}, {feeOf(c.fee_bps)} fee</span></span>{may && <Button variant="outline" aria-label={`Add ${c.name}`} disabled={send.isPending} onClick={() => send.mutate({ path: "/channels", body: { kind: c.kind } }, { onSuccess: () => toast.success(`${c.name} added`) })}><Plus />Add</Button>}</li>)}
                  </ul>
                </Panel>
              )}
            </div>
          );
        }}
      </Load>
    </>
  );
}
