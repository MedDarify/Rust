"use client";

import { ArrowLeft, Check, CheckCheck, FileText, PenLine, RotateCcw, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ByAgent } from "@/components/agents/parts";
import { NewMessage } from "@/components/inbox/message";
import { TemplatesDialog } from "@/components/inbox/templates";
import { Card, Choices, Empty, Filter, Load, Pager, Panel, Person, PersonMark, Row, SearchField, Tag } from "@/components/shared/bits";
import { Progress } from "@/components/shared/pieces";
import { ShipmentTag, wayOf, windowOf } from "@/components/shipment/parts";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { act } from "@/lib/act";
import { count, plural, share } from "@/lib/format";
import { useCan, useNow, useParam, useSearchText } from "@/lib/hooks";
import { CUSTOMER, DRIVER, named } from "@/lib/names";
import { messageOf } from "@/lib/problem";
import { ago, clock, dayLong, dayOf, today, when } from "@/lib/time";
import type { Draft, Message, Thread, ThreadFile, Threads } from "@/lib/types";
import { api } from "@/store/api";
import { TONES } from "./exception";

const SHOW = ["", "WAITING", "DONE"] as const;
type Show = (typeof SHOW)[number];
const SIZE = 40;

export function Inbox() {
  const can = useCan();
  const [id, setId] = useParam("t", "");
  const [show, setShow] = useParam<Show>("show", "", SHOW);
  const [from, setFrom] = useParam("from", "", ["", "CUSTOMER", "DRIVER"]);
  const [page, setPage] = useParam("page", "1");
  const { typed, setTyped, calm } = useSearchText();
  const [open, setOpen] = useState<"" | "new" | "templates">("");
  const n = Math.max(1, Number(page) || 1);
  const q = api.useThreadsQuery({ q: calm, state: show, kind: from, page: n, size: SIZE });
  const tally = (key: string) => q.data?.tallies.find((t) => t.key === key)?.count ?? 0;
  return (
    <Page crumbs={[{ name: "People and fleet" }, { name: "Inbox" }]} title="Inbox" actions={<><Button variant="outline" onClick={() => setOpen("templates")}><FileText />Templates</Button>{can("message") && <Button onClick={() => setOpen("new")}><PenLine />New message</Button>}</>}>
      <div className="grid gap-4 lg:h-[calc(100dvh-10.5rem)] lg:min-h-[36rem] lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[20.5rem_minmax(0,1fr)_18.5rem]">
        <section aria-label="Conversations" className={cn("flex min-h-0 min-w-0 flex-col rounded-2xl bg-panel p-2.5", id && "max-lg:hidden")}>
          <div className="flex gap-2 [&_[data-slot=select-trigger]]:bg-sheet"><SearchField label="Search" value={typed} onChange={setTyped} className="min-w-0 flex-1 [&_input]:bg-sheet" /><Filter label="Who wrote" value={from} onChange={(v) => { setFrom(v as typeof from); setPage("1"); }} all="Everybody" options={[{ value: "CUSTOMER", label: "Customers" }, { value: "DRIVER", label: "Drivers" }]} /></div>
          <Choices<Show> label="Show" value={show} onChange={(v) => { setShow(v); setPage("1"); }} className="my-2.5 bg-well w-full [&>button]:h-7.5 [&>button]:flex-1 [&>button]:justify-center" options={[{ value: "", label: "Open", count: tally("ALL") }, { value: "WAITING", label: "Waiting", count: tally("WAITING") }, { value: "DONE", label: "Done", count: tally("DONE") }]} />
          <div className="quiet-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <Load q={q} rows={4}>
              {(d) => d.threads.length ? <ul className="grid gap-1">{d.threads.map((t) => <ThreadRow key={t.id} thread={t} on={t.id === id} onPick={() => setId(t.id)} />)}</ul> : <Empty title={calm ? "Nothing fits" : show === "WAITING" ? "Everybody has an answer" : "No conversation here"} />}
            </Load>
          </div>
          {q.data && <Pager page={n} pages={Math.ceil(q.data.total / SIZE)} onChange={(p) => setPage(String(p))} />}
        </section>
        {id ? <Conversation key={id} id={id} onBack={() => setId("")} /> : <Nothing data={q.data} onPick={setId} />}
      </div>
      {open === "new" && <NewMessage onClose={() => setOpen("")} onSent={setId} />}
      {open === "templates" && <TemplatesDialog onClose={() => setOpen("")} />}
    </Page>
  );
}

function ThreadRow({ thread: t, on, onPick }: { thread: Thread; on: boolean; onPick: () => void }) {
  const now = useNow() || Date.parse(t.lastAt);
  return (
    <li>
      <button type="button" aria-current={on || undefined} onClick={onPick} className={cn("ring-focus flex w-full gap-2.5 rounded-xl p-2.5 text-left", on ? "bg-sheet shadow-sm" : "hover:bg-sheet/60")}>
        <PersonMark name={t.name} className="size-8.5" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2"><span className={cn("truncate text-sm", t.unread ? "font-semibold" : "font-medium")}>{t.name}</span><span className="figure shrink-0 text-xs text-soft">{ago(t.lastAt, now).replace(" ago", "")}</span></span>
          <span className="block truncate text-xs text-soft">{t.company}{t.shipment && `, ${t.shipment}`}</span>
          <span className={cn("mt-1 line-clamp-1 text-[0.8125rem]", t.unread ? "text-ink" : "text-soft")}>{t.last}</span>
          {(t.waiting || t.unread) && t.state !== "DONE" && <span className="mt-1.5 flex gap-1.5">{t.waiting && <Tag tone="warn" className="h-5 px-2">waits for an answer</Tag>}{t.unread && <Tag tone="brand" className="h-5 px-2">new</Tag>}</span>}
        </span>
      </button>
    </li>
  );
}

/** Before a conversation is picked. Opening one marks it as read, so nothing opens on its own. */
function Nothing({ data, onPick }: { data?: Threads; onPick: (id: string) => void }) {
  const waits = (data?.threads ?? []).filter((t) => t.waiting && t.state === "OPEN");
  const oldest = waits.at(-1);
  return (
    <div className="grid min-h-80 place-content-center justify-items-center gap-1 rounded-2xl border border-dashed border-input p-6 text-center max-lg:hidden xl:col-span-2">
      <p className="thin text-3xl">{waits.length ? `${plural(waits.length, "person", "people")} wait for an answer` : "Pick a conversation"}</p>
      <p className="max-w-[46ch] text-sm text-soft">{oldest ? `${oldest.name} from ${oldest.company} waits since ${when(oldest.lastAt)}, longer than anybody else.` : "Messages from customers and drivers come in here."}</p>
      {oldest && <Button variant="dark" className="mt-4" onClick={() => onPick(oldest.id)}>Answer {oldest.name.split(" ")[0]} first</Button>}
    </div>
  );
}

function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const q = api.useThreadQuery(id);
  if (!q.data) return <div className="xl:col-span-2"><Load q={q}>{() => null}</Load></div>;
  return (
    <>
      <Chat file={q.data} onBack={onBack} />
      <Beside file={q.data} />
    </>
  );
}

function Chat({ file, onBack }: { file: ThreadFile; onBack: () => void }) {
  const { thread: t, messages } = file;
  const can = useCan();
  const end = useRef<HTMLDivElement>(null);
  const [change, { isLoading }] = api.useChangeThreadMutation();
  const done = t.state === "DONE";
  // The newest message is the one to read, so the box starts and stays at its end.
  useEffect(() => {
    const box = end.current?.parentElement;
    box?.scrollTo({ top: box.scrollHeight });
  }, [messages.length]);
  return (
    <section aria-label={`Conversation with ${t.name}`} className="flex min-h-0 min-w-0 flex-col rounded-2xl bg-panel">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Back to all conversations" onClick={onBack}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1"><h2 className="truncate text-[0.9375rem] font-medium">{t.subject}</h2><p className="truncate text-xs text-soft">{t.name}, {t.kind === "DRIVER" ? "driver" : t.company}</p></div>
        {can("message") && <Button variant="outline" size="sm" disabled={isLoading} onClick={() => act(change({ id: t.id, state: done ? "OPEN" : "DONE" }), done ? "Open again" : "Marked as done")}>{done ? <><RotateCcw />Open again</> : <><Check />Done</>}</Button>}
      </header>
      <div role="log" aria-label="Messages" tabIndex={0} className="quiet-scroll ring-focus min-h-64 flex-1 overflow-y-auto px-4 py-4">
        <ol className="grid gap-2.5">{messages.map((m, i) => <Bubble key={m.id} message={m} day={i === 0 || dayOf(messages[i - 1].at) !== dayOf(m.at)} />)}</ol>
        <div ref={end} />
      </div>
      {can("message") && !done && <Composer file={file} />}
    </section>
  );
}

function Bubble({ message: m, day }: { message: Message; day: boolean }) {
  return (
    <>
      {day && <li className="my-1.5 text-center text-xs text-soft">{dayOf(m.at) === today() ? "Today" : dayLong(m.at)}</li>}
      <li className={cn("flex max-w-[88%] flex-col gap-1 sm:max-w-[74%]", m.out ? "items-end justify-self-end" : "justify-self-start")}>
        <p className={cn("rounded-2xl px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap", m.out ? "rounded-br-md bg-ink text-sheet" : "rounded-bl-md bg-sheet")}>{m.text}</p>
        <p className="flex items-center gap-1.5 px-1 text-xs text-soft">{m.agent ? <ByAgent className="gap-1.5 text-xs [&>span:first-child]:size-4">{m.who}</ByAgent> : <span>{m.who}</span>}<span className="figure">{clock(m.at)}</span>{m.out && m.read && <CheckCheck className="size-3.5" aria-label="Read" />}</p>
      </li>
    </>
  );
}

/** Where the answer is written. An agent prepares it from live data, a person sends it. */
function Composer({ file }: { file: ThreadFile }) {
  const { thread: t } = file;
  const [own, setOwn] = useState<Draft | null>(null);
  const [text, setText] = useState<string | null>(null);
  const draft = own ?? file.draft;
  const shown = text ?? draft?.text ?? "";
  const { data: templates } = api.useTemplatesQuery();
  const [write, { isLoading: writing }] = api.useDraftMutation();
  const [send, { isLoading }] = api.useSendMutation();
  const ask = async (tone: string, topic?: string) => {
    const r = await write({ thread: t.id, tone, ...(topic && { topic }) });
    if (!r.data) return void toast.error(messageOf(r.error));
    setOwn(r.data);
    setText(null);
  };
  const agent = !!draft && shown === draft.text && shown !== "";
  const submit = async () => {
    if (!shown.trim() || isLoading) return;
    if (await act(send({ thread: t.id, text: shown.trim(), drafted: agent, template: agent ? draft.template : "" }), "Message sent")) {
      setOwn(null);
      setText("");
    }
  };
  return (
    <form className={cn("m-2.5 mt-0 rounded-xl border p-3", agent ? "border-tint-line bg-tint" : "bg-sheet")} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
        {agent ? <ByAgent>Prepared by the Customer Agent</ByAgent> : <span className="text-[0.8125rem] font-medium">Your answer</span>}
        {draft ? <Choices label="Tone" value={draft.tone} options={TONES} onChange={(tone) => void ask(tone)} className="bg-sheet/70 dark:bg-panel [&>button]:h-7 [&>button]:px-3" /> : <Button type="button" variant="ghost" size="sm" disabled={writing} onClick={() => void ask("PLAIN")}><Sparkles />Prepare an answer</Button>}
      </div>
      <Textarea aria-label={`Answer to ${t.name}`} placeholder={`Write to ${t.name.split(" ")[0]}`} value={shown} maxLength={4000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} className={cn("max-h-52 min-h-20 resize-none border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent", writing && "opacity-60")} />
      {agent && draft.why && <p className="mt-1 text-xs text-soft">{draft.why}</p>}
      {file.replies.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1.5">{file.replies.map((r) => <button key={r} type="button" className="ring-focus rounded-full border border-input bg-sheet px-3 py-1 text-left text-xs hover:bg-muted" onClick={() => setText(r)}>{r}</button>)}</div>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="sm" />}><FileText />Use a template</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60"><DropdownMenuGroup><DropdownMenuLabel>Filled in from live data</DropdownMenuLabel>{templates?.templates.map((x) => <DropdownMenuItem key={x.id} onClick={() => void ask(draft?.tone ?? "PLAIN", x.topic)}>{x.name}</DropdownMenuItem>)}</DropdownMenuGroup></DropdownMenuContent>
        </DropdownMenu>
        <span className="flex items-center gap-3"><span className="text-xs text-soft max-sm:hidden">⌘ and Enter to send</span><Button type="submit" variant="dark" disabled={!shown.trim() || isLoading}><Send />Send</Button></span>
      </div>
    </form>
  );
}

/** What there is to know while writing: the load, the person, the talk so far. */
function Beside({ file }: { file: ThreadFile }) {
  const { thread: t } = file;
  const { data: ship } = api.useShipmentQuery(t.shipment, { skip: !t.shipment });
  const s = ship?.shipment;
  return (
    <aside aria-label="Facts" className="quiet-scroll grid min-h-0 min-w-0 content-start gap-4 lg:max-xl:hidden xl:overflow-y-auto">
      {s && (
        <Panel title={<Link href={`/app/shipments/${s.id}`} className="ring-focus rounded-sm underline-offset-4 hover:underline">{s.id}</Link>} action={<ShipmentTag shipment={s} />}>
          <Card>
            <p className="text-sm font-medium">{wayOf(s)}</p>
            <Progress value={s.state === "DELIVERED" ? 1 : s.progress} className="mt-3" tone={s.lateMinutes > 0 ? "warn" : "brand"} />
            <dl className="mt-2">
              <Row label="Now">{s.state === "MOVING" ? `near ${s.near}` : s.state === "DELIVERED" ? "arrived" : `in ${s.pickup.city}`}</Row>
              <Row label={s.doneAt ? "Arrived" : "Expected"}><span className={cn(s.lateMinutes > 0 && "text-bad-ink")}>{s.doneAt ? when(s.doneAt) : s.eta ? when(s.eta) : "not known yet"}</span></Row>
              <Row label="Window">{windowOf(s.drop)}</Row>
              {t.kind === "CUSTOMER" && s.driver && <Row label="Driver"><Link className="underline underline-offset-4" href={`/app/drivers/${s.driverId}`}>{s.driver}</Link></Row>}
            </dl>
          </Card>
        </Panel>
      )}
      {t.kind === "DRIVER" && t.driverId ? <DriverFacts id={t.driverId} /> : t.customerId && <CustomerFacts id={t.customerId} contact={t.name} />}
      {file.summary.length > 0 && <Panel tone="agent" title={<ByAgent>In short</ByAgent>}><ul className="-mt-1 grid gap-1.5 text-[0.8125rem]">{file.summary.map((x) => <li key={x}>{x}</li>)}</ul></Panel>}
    </aside>
  );
}
function CustomerFacts({ id, contact }: { id: string; contact: string }) {
  const { data } = api.useCustomerQuery(id);
  if (!data) return null;
  const c = data.customer;
  const person = data.contacts.find((x) => x.name === contact);
  return (
    <Panel title="Customer">
      <Card>
        <Person name={contact} sub={person?.job || c.name} />
        <dl className="mt-2">
          <Row label="Company"><Link className="underline underline-offset-4" href={`/app/customers/${id}`}>{c.name}</Link></Row>
          {person?.phone && <Row label="Phone"><a className="figure" href={`tel:${person.phone.replaceAll(" ", "")}`}>{person.phone}</a></Row>}
          <Row label="On the way now">{plural(c.active, "load")}</Row>
          <Row label="On time, 90 days">{share(c.onTime, 1)}</Row>
          <Row label="State">{named(CUSTOMER, c.state).name}, health {c.health}</Row>
        </dl>
      </Card>
    </Panel>
  );
}
function DriverFacts({ id }: { id: string }) {
  const { data } = api.useDriverQuery(id);
  if (!data) return null;
  const d = data.driver;
  return (
    <Panel title="Driver">
      <Card>
        <Person name={d.name} sub={d.home} />
        <dl className="mt-2">
          <Row label="Profile"><Link className="underline underline-offset-4" href={`/app/drivers/${id}`}>{id}</Link></Row>
          <Row label="Phone"><a className="figure" href={`tel:${d.phone.replaceAll(" ", "")}`}>{d.phone}</a></Row>
          <Row label="Now">{named(DRIVER, d.state).name}{d.near && `, near ${d.near}`}</Row>
          <Row label="Driven today">{count(d.hoursToday, 1)} of 9 h</Row>
          {d.vehicleId && <Row label="Truck"><Link className="underline underline-offset-4" href={`/app/vehicles/${d.vehicleId}`}>{d.vehicleId}</Link></Row>}
        </dl>
      </Card>
    </Panel>
  );
}
