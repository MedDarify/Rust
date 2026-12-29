"use client";

import { MessagesSquare, PhoneIncoming, Search } from "lucide-react";
import { Fragment } from "react";
import { Blocks, Card, Choices, Empty, Load, PageHead, Pager, SearchField } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { useParam, useSearchText } from "@/lib/hooks";
import { dayName } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api, type TalkFilter } from "@/store/api";
import { TalkItem } from "./bits";

const ALL = ["ALL", "PHONE", "CHAT", "EMAIL", "TEXT"] as const;
const ENDS = ["ALL", "BOOKED", "HANDED", "ANSWERED"] as const;
const NAMES = { ALL: "All", PHONE: "Calls", CHAT: "Chats", EMAIL: "Emails", TEXT: "Texts" };
const ENDED = { ALL: "Any end", BOOKED: "Booked", HANDED: "Handed to you", ANSWERED: "Answered" };

export function TalkList() {
  const [channel, setChannel] = useParam<NonNullable<TalkFilter["channel"]>>("channel", "ALL", ALL);
  const [outcome, setOutcome] = useParam<NonNullable<TalkFilter["outcome"]>>("end", "ALL", ENDS);
  const [page, turn] = useParam("page", "1");
  const { typed, setTyped, calm } = useSearchText();
  const n = Number(page) || 1;
  const q = api.useTalksQuery({ q: calm, channel, outcome, page: n - 1 });
  const dispatch = useStoreDispatch();
  const counts = q.data?.counts;
  return (
    <Blocks>
      <PageHead title="Conversations" note="Every call, chat, email and text, word for word." action={<Button onClick={() => dispatch(show("practice"))}><PhoneIncoming />Let one call</Button>} />
      <div className="flex flex-wrap items-center gap-4">
        <Choices label="Kind of conversation" value={channel} onChange={(v) => (turn("1"), setChannel(v))} options={ALL.map((c) => ({ value: c, label: NAMES[c], count: counts?.[c] }))} />
        <Choices label="How it ended" value={outcome} onChange={(v) => (turn("1"), setOutcome(v))} options={ENDS.map((o) => ({ value: o, label: ENDED[o] }))} />
        <SearchField label="Search words" value={typed} onChange={(t) => (turn("1"), setTyped(t))} className="w-full sm:ml-auto sm:w-56" />
      </div>
      <Load q={q} rows={1} height="h-[60dvh]">
        {(d) => (d.talks.length ? (
          <>
            <Card className="p-1.5">
              <ul className="grid gap-x-1.5 gap-y-0.5 xl:grid-cols-2">
                {d.talks.map((t, i) => {
                  const day = dayName(t.startedAt);
                  return <Fragment key={t.id}>{(!i || dayName(d.talks[i - 1].startedAt) !== day) && <li className="px-2.5 pt-3 pb-1 text-sm font-semibold first:pt-2 xl:col-span-2">{day}</li>}<li className="min-w-0"><TalkItem talk={t} /></li></Fragment>;
                })}
              </ul>
            </Card>
            <Pager page={n} pages={Math.ceil(d.counts[channel] / 30)} onChange={(p) => turn(String(p))} />
          </>
        ) : <Card><Empty icon={calm ? Search : MessagesSquare} title={calm ? `Nothing found for “${calm}”` : "No conversations like this"} action={!calm && <Button variant="outline" onClick={() => dispatch(show("practice"))}><PhoneIncoming />Let a pretend customer call</Button>}>Your AI team writes down every word here.</Empty></Card>)}
      </Load>
    </Blocks>
  );
}
