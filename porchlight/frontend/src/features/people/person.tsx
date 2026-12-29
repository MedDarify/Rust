"use client";

import { BellOff, CalendarPlus, Check, CircleHelp, Clock4, Mail, MapPin, Pencil, Phone, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Blocks, Card, Empty, Load, PageHead, Row, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { Face } from "@/components/shared/face";
import { errorOf, FormDialog, otherError, SwitchField, TextField, useForm } from "@/components/shared/form";
import { HelperMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Fact, PersonView } from "@/gen/views";
import { act } from "@/lib/act";
import { isNobody, plural, shortName, wants } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { CHANNELS } from "@/lib/names";
import { dayLong, waited, when } from "@/lib/time";
import { show, useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { CallBack } from "../callback";
import { TalkItem, VisitItem } from "../talks/bits";

export function Person({ id }: { id: string }) {
  const q = api.usePersonQuery(id);
  return <Blocks><Load q={q} rows={3} height="h-48">{(p) => <Inside person={p} />}</Load></Blocks>;
}

function Inside({ person: p }: { person: PersonView }) {
  const [edit, setEdit] = useState(false);
  const [drop, setDrop] = useState(false);
  const dispatch = useStoreDispatch();
  const router = useRouter();
  const [change, { isLoading }] = api.useChangePersonMutation();
  const [remove, removing] = api.useDropPersonMutation();
  return (
    <>
      <PageHead
        back={{ href: "/app/people", name: "People" }}
        face={<Face face={p.face} className="size-14 sm:size-16" />}
        title={p.name}
        note={`${p.kind === "CUSTOMER" ? "Customer" : "New"}${p.channel ? `, came by ${CHANNELS[p.channel].name.toLowerCase()}` : ""}. First seen ${when(p.firstSeen).toLowerCase().startsWith("yesterday") ? "yesterday" : `on ${dayLong(p.firstSeen)}`}.`}
        action={<><Button variant="outline" onClick={() => setEdit(true)}><Pencil />Change</Button><Button variant="outline" onClick={() => dispatch(show({ window: "visit", personId: p.id }))}><CalendarPlus />Book a visit</Button>{!p.waitingSince && <CallBack person={p} />}</>}
      />
      {p.waitingSince && <NextStep person={p} />}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          {p.want && (
            <section className="flex items-start gap-4 rounded-2xl bg-moss-soft p-4">
              <HelperMark />
              <div><p className="text-lg leading-snug font-semibold tracking-[-0.01em]">{wants(p.want)}</p><p className="mt-1 text-sm text-moss-ink">Written down by your AI team</p></div>
            </section>
          )}
          <Card title="Conversations" note={plural(p.talks.length, "conversation")}>
            {p.talks.length ? <ul className="-m-1.5 grid gap-1">{p.talks.map((t) => <li key={t.id}><TalkItem talk={t} withPerson={false} /></li>)}</ul> : <Empty title="No conversations yet">You added this person yourself.</Empty>}
          </Card>
          {p.visits.length > 0 && <Card title="Visits"><ul className="-m-1.5 grid gap-1">{p.visits.map((v) => <li key={v.id}><VisitItem visit={v} /></li>)}</ul></Card>}
        </div>
        <div className="grid content-start gap-4">
          <Card title="Contact">
            <ul className="grid gap-2.5 text-sm">
              <Reach icon={Phone} href={p.phone ? `tel:${p.phone.replace(/[^\d+]/g, "")}` : undefined}>{p.phone ?? "No phone number"}</Reach>
              <Reach icon={Mail} href={p.email ? `mailto:${p.email}` : undefined}>{p.email ?? "No email address"}</Reach>
              <Reach icon={MapPin} href={p.address ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(p.address)}` : undefined}>{p.address || "No address"}</Reach>
            </ul>
          </Card>
          <Facts person={p} />
          {p.asks.length > 0 && <Card title={isNobody(p.name) ? "Ask this too" : `Ask ${shortName(p.name)} this too`}><ul className="grid gap-2 text-sm">{p.asks.map((a) => <li key={a} className="flex items-start gap-2"><CircleHelp aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />{a}</li>)}</ul></Card>}
          <Card>
            <SwitchField label="Leave this person alone" hint="Your AI team never writes or calls again. Answers still work when this person contacts you." checked={p.leaveAlone} disabled={isLoading} onChange={(leaveAlone) => void act(change({ id: p.id, leaveAlone }))} />
            {p.leaveAlone && <Tag icon={BellOff} className="w-fit">Left alone</Tag>}
          </Card>
          <Button variant="ghost" className="w-fit text-bad-ink" onClick={() => setDrop(true)}><Trash2 />Delete everything about {isNobody(p.name) ? "this person" : shortName(p.name)}</Button>
        </div>
      </div>
      {edit && <Edit person={p} close={() => setEdit(false)} />}
      <Confirm open={drop} onClose={() => setDrop(false)} title={`Delete ${p.name}?`} action="Delete" busy={removing.isLoading} onConfirm={async () => { if (await act(remove(p.id), "Deleted")) router.replace("/app/people"); }}>This deletes the conversations and visits too. It can’t be undone.</Confirm>
    </>
  );
}

/** What a person of the shop should do now. */
function NextStep({ person: p }: { person: PersonView }) {
  const now = useNow();
  const [change, { isLoading }] = api.useChangePersonMutation();
  return (
    <section className="night flex flex-wrap items-center gap-4 p-4">
      <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-pine-lift text-lamp"><Clock4 className="size-5" /></span>
      <div className="min-w-0 flex-1 basis-56"><h2 className="text-lg leading-tight font-semibold">{p.step}</h2><p className="mt-0.5 text-sm text-pine-soft">{p.waitingSince && `Has been waiting for ${waited(p.waitingSince, now || undefined)}`}{p.stepBy && `. Promised ${when(p.stepBy).replace(/^[A-Z](?=[a-z]+,)/, (c) => c.toLowerCase())}.`}</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="lift" disabled={isLoading} onClick={() => void act(change({ id: p.id, waiting: false }), "Done. This person waits no longer.")}><Check />Done</Button><CallBack person={p} variant="light" /></div>
    </section>
  );
}
function Reach({ icon: Icon, href, children }: { icon: typeof Phone; href?: string; children: React.ReactNode }) {
  const inside = <><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-well text-soft"><Icon className="size-4" /></span><span className="min-w-0 break-words">{children}</span></>;
  return <li>{href ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="ring-focus flex items-center gap-2.5 rounded-lg font-medium hover:underline">{inside}</a> : <span className="flex items-center gap-2.5 text-soft">{inside}</span>}</li>;
}
function Facts({ person: p }: { person: PersonView }) {
  const [edit, setEdit] = useState(false);
  return (
    <Card title="What we know" action={<Button variant="ghost" size="sm" onClick={() => setEdit(true)}><Pencil />Change</Button>}>
      {p.facts.length ? <dl>{p.facts.map((f) => <Row key={f.label} label={f.label}>{f.value}</Row>)}</dl> : <p className="text-sm text-soft">Your AI team writes down here what it hears, like a size or a date.</p>}
      {edit && <EditFacts person={p} close={() => setEdit(false)} />}
    </Card>
  );
}
function EditFacts({ person: p, close }: { person: PersonView; close: () => void }) {
  const [rows, setRows] = useState<Fact[]>(p.facts.length ? p.facts : [{ label: "", value: "" }]);
  const [change, { isLoading, error }] = api.useChangePersonMutation();
  const put = (i: number, x: Partial<Fact>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...x } : r)));
  return (
    <FormDialog open onClose={close} title="What we know" submit="Save" busy={isLoading} error={otherError(error, [])} onSubmit={async () => { if ("data" in (await change({ id: p.id, facts: rows.filter((r) => r.label.trim() || r.value.trim()) }))) close(); }}>
      <div className="grid gap-2">
        {rows.map((r, i) => <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2"><Input aria-label="What" placeholder="Size" value={r.label} onChange={(e) => put(i, { label: e.target.value })} className="h-10" /><Input aria-label="Value" placeholder="5 by 6 meters" value={r.value} onChange={(e) => put(i, { value: e.target.value })} className="h-10" /><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${r.label || "this line"}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><X /></Button></div>)}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows([...rows, { label: "", value: "" }])}><Plus />Add a line</Button>
      </div>
    </FormDialog>
  );
}
function Edit({ person: p, close }: { person: PersonView; close: () => void }) {
  const [change, { isLoading, error }] = api.useChangePersonMutation();
  const { values, text, set } = useForm({ name: p.name, phone: p.phone ?? "", email: p.email ?? "", address: p.address, want: p.want, customer: p.kind === "CUSTOMER" });
  return (
    <FormDialog open onClose={close} title={`Change ${p.name}`} submit="Save" busy={isLoading} error={otherError(error, ["name", "phone", "email", "address", "want"])} onSubmit={async () => { const { customer, ...x } = values; if ("data" in (await change({ id: p.id, ...x, kind: customer ? "CUSTOMER" : "NEW" }))) close(); }}>
      <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} /><TextField label="Email" type="email" error={errorOf(error, "email")} {...text("email")} /></div>
      <TextField label="Address" error={errorOf(error, "address")} {...text("address")} />
      <TextField label="Wants" error={errorOf(error, "want")} {...text("want")} />
      <SwitchField label="Is a customer" hint="Somebody who has bought something from you" checked={values.customer} onChange={(v) => set("customer", v)} />
    </FormDialog>
  );
}
