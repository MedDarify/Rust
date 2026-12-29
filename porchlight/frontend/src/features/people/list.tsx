"use client";

import { BellOff, CheckCheck, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { Blocks, Card, ChannelTag, Choices, Empty, Load, PageHead, Pager, SearchField, Tag } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { Button } from "@/components/ui/button";
import type { PersonLine } from "@/gen/views";
import { wants } from "@/lib/format";
import { useNow, useParam, useSearchText } from "@/lib/hooks";
import { short, waited } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api, type PeopleFilter } from "@/store/api";
import { CallBack } from "../callback";

const SHOWS = ["ALL", "WAITING", "NEW", "CUSTOMER", "ALONE"] as const;
type Show = NonNullable<PeopleFilter["show"]>;

export function PeopleList() {
  const [which, pick] = useParam<Show>("show", "ALL", SHOWS);
  const [page, turn] = useParam("page", "1");
  const { typed, setTyped, calm } = useSearchText();
  const q = api.usePeopleQuery({ q: calm, show: which, page: (Number(page) || 1) - 1 });
  const all = api.usePeopleQuery({}).data;
  const dispatch = useStoreDispatch();
  const pages = Math.ceil((q.data?.total ?? 0) / 40);
  return (
    <Blocks>
      <PageHead title="People" note="Everybody who called, wrote or chatted with you, and what they want." action={<Button onClick={() => dispatch(show("person"))}><UserPlus />Add a person</Button>} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Choices label="Which people" value={which} onChange={(v) => (turn("1"), pick(v))} options={[{ value: "ALL", label: "Everybody" }, { value: "WAITING", label: "Waiting for you", count: all?.waiting }, { value: "NEW", label: "New" }, { value: "CUSTOMER", label: "Customers", count: all?.customers }, { value: "ALONE", label: "Left alone" }]} />
        <SearchField label="Search people" value={typed} onChange={(t) => (turn("1"), setTyped(t))} className="w-full sm:w-64" />
      </div>
      <Load q={q} rows={1} height="h-[60dvh]">
        {(d) => (d.people.length ? (
          <>
            <Card className="gap-0 py-1.5">
              <ul>{d.people.map((p) => <Line key={p.id} person={p} />)}</ul>
            </Card>
            <Pager page={Number(page) || 1} pages={pages} onChange={(n) => turn(String(n))} />
          </>
        ) : (
          <Card><Empty icon={calm ? Search : which === "WAITING" ? CheckCheck : BellOff} title={calm ? `Nobody found for “${calm}”` : which === "WAITING" ? "Nobody waits for you" : which === "ALONE" ? "Nobody asked to be left alone" : "Nobody here yet"}>{which === "ALONE" && !calm ? "When somebody says “please stop”, your team never writes or calls again." : undefined}</Empty></Card>
        ))}
      </Load>
    </Blocks>
  );
}

function Line({ person: p }: { person: PersonLine }) {
  const now = useNow();
  return (
    <li className="flex items-center gap-4 border-b py-2.5 last:border-0">
      <Link href={`/app/people/${p.id}`} className="ring-focus grid min-w-0 flex-1 items-center gap-x-4 rounded-lg md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_12.5rem]">
        <span className="flex min-w-0 items-center gap-2.5"><Face face={p.face} className="size-10" /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-sm text-soft">{p.phone ?? p.email ?? "No number yet"}</span></span></span>
        <span className="hidden min-w-0 md:block"><span className="block truncate text-sm">{wants(p.want) || p.step || "Nothing open"}</span>{p.waitingSince && <span className="block truncate text-sm text-warn-ink">Has been waiting for {waited(p.waitingSince, now || undefined)}</span>}</span>
        <span className="hidden flex-wrap items-center gap-1.5 md:flex">{p.leaveAlone && <Tag icon={BellOff}>Left alone</Tag>}{p.kind === "CUSTOMER" && <Tag tone="good">Customer</Tag>}{p.channel && <ChannelTag channel={p.channel} />}</span>
      </Link>
      <span className="flex shrink-0 justify-end sm:w-36">{p.waitingSince ? <CallBack person={p} size="sm" /> : <time className="hidden text-sm text-soft sm:block">{short(p.lastSeen)}</time>}</span>
    </li>
  );
}
