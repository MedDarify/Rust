"use client";

import { ArrowDownToLine } from "lucide-react";
import Link from "next/link";
import { Orb } from "@/components/art/logo";
import { Choices, Empty, Filter, Load, Pager, PersonMark, SearchField } from "@/components/shared/bits";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { useParam, useSearchText } from "@/lib/hooks";
import { AREAS, pageOfId, picks } from "@/lib/names";
import { clock, dayLong, dayOf, today } from "@/lib/time";
import type { LogEntry } from "@/lib/types";
import { api } from "@/store/api";

const SIZE = 50;
/** Who did what, people and agents in one list. Nothing in it can be changed. */
export function LogPage() {
  const { typed, setTyped, calm } = useSearchText();
  const [kind, setKind] = useParam("who", "", ["", "AGENT", "PERSON"]);
  const [area, setArea] = useParam("area", "");
  const [page, setPage] = useParam("page", "1");
  const n = Math.max(1, Number(page) || 1);
  const q = api.useLogQuery({ q: calm, kind, state: area, page: n, size: SIZE });
  const file = new URLSearchParams(Object.entries({ q: calm, kind, state: area }).filter(([, v]) => v));
  return (
    <Page crumbs={[{ name: "Agents", href: "/app/agents" }, { name: "Log" }]} title="Log" note="Everything people and agents changed. Entries can only be added." actions={<Button variant="outline" nativeButton={false} render={<a href={`/api/log.csv?${file}`} download />}><ArrowDownToLine />Save as CSV</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Choices label="Who" value={kind} onChange={(v) => { setKind(v); setPage("1"); }} options={[{ value: "", label: "Everybody" }, { value: "AGENT", label: "Agents" }, { value: "PERSON", label: "People" }]} />
        <Filter label="Area" value={area} onChange={(v) => { setArea(v); setPage("1"); }} all="All areas" options={picks(AREAS)} />
        <SearchField label="Name, number, word" value={typed} onChange={(v) => { setTyped(v); if (page !== "1") setPage("1"); }} className="w-60 max-sm:w-full lg:ml-auto" />
      </div>
      <Load q={q} rows={4}>
        {(d) => d.entries.length ? (
          <>
            <p className="mb-3 text-[0.8125rem] text-soft">{plural(d.total, "entry", "entries")}</p>
            <Days entries={d.entries} />
            <Pager page={n} pages={Math.ceil(d.total / SIZE)} onChange={(p) => setPage(String(p))} />
          </>
        ) : <Empty title={calm || kind || area ? "Nothing fits" : "The log is empty"}>{calm || kind || area ? "Try fewer filters." : "The first change shows up here."}</Empty>}
      </Load>
    </Page>
  );
}

function Days({ entries }: { entries: LogEntry[] }) {
  const days = Map.groupBy(entries, (e) => dayOf(e.at));
  return [...days].map(([d, rows]) => (
    <section key={d} className="mb-4 rounded-2xl bg-panel p-1.5">
      <h2 className="px-3 py-2.5 text-[0.8125rem] font-medium">{d === today() ? "Today" : dayLong(rows[0].at)}</h2>
      <ol className="overflow-hidden rounded-xl bg-sheet">
        {rows.map((e) => (
          <li key={e.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b px-3 py-2.5 text-[0.8125rem] last:border-0 md:grid-cols-[3.5rem_13rem_minmax(0,1fr)_7rem_6.5rem]">
            <time dateTime={e.at} className="figure text-soft">{clock(e.at)}</time>
            <span className="flex min-w-0 items-center gap-2 max-md:order-last max-md:col-start-2 max-md:mt-1 max-md:text-xs max-md:text-soft">{e.agent ? <Orb className="size-6" /> : <PersonMark name={e.who} className="size-6 text-[0.625rem]" />}<span className="truncate md:font-medium">{e.who}</span></span>
            <span className="min-w-0 break-words">{e.text}</span>
            <span className="text-soft max-md:hidden">{AREAS[e.area] ?? e.area}</span>
            <Target id={e.target} area={e.area} />
          </li>
        ))}
      </ol>
    </section>
  ));
}
function Target({ id, area }: { id: string; area: string }) {
  const href = area === "inbox" && /^[0-9a-f]{24}$/.test(id) ? `/app/inbox?t=${id}` : area === "customers" && /^[a-z0-9-]+$/.test(id) ? `/app/customers/${id}` : pageOfId(id);
  return <span className="figure text-right">{href ? <Link href={href} className="ring-focus rounded-sm whitespace-nowrap underline underline-offset-4">{/^[0-9a-f]{24}$/.test(id) || area === "customers" ? "Open" : id}</Link> : null}</span>;
}
