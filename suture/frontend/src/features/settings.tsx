"use client";

import { Activity, BookOpen, Check, CircleX, Copy, ExternalLink, Minus, Plus, Trash2, Waypoints } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Empty, Filter, Load, PageHead, Pager, Panel, Person, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { act } from "@/lib/act";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { AREAS, picks, RIGHTS, ROLES, targetPage } from "@/lib/names";
import { type Tab, TABS } from "@/lib/tabs";
import { ago, clock, day as dayName, dayOf, readDays } from "@/lib/time";
import type { Area, LogLine, Me, Role, Services } from "@/lib/types";
import { api } from "@/store/api";

const ADMIN: Tab[] = ["practice", "people", "activity", "services"];

export function Settings({ tab }: { tab: Tab }) {
  const can = useCan();
  const { data: me } = api.useMeQuery();
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => can("admin") || !ADMIN.includes(t));
  if (!me) return null;
  return (
    <>
      <nav aria-label="Settings" className="mb-5 overflow-x-auto [scrollbar-width:none]"><ul className="flex gap-1">{tabs.map((t) => <li key={t}><Link href={`/app/settings/${t}`} aria-current={t === tab ? "page" : undefined} className={cn("ring-focus flex h-8 items-center rounded-lg px-3 text-sm whitespace-nowrap", t === tab ? "bg-mint font-medium" : "text-soft hover:bg-well hover:text-ink")}>{TABS[t]}</Link></li>)}</ul></nav>
      {!tabs.includes(tab) ? <Empty title="Not part of your role">Ask the owner of the practice when you need this page.</Empty> : { account: <Account me={me} />, people: <People me={me} />, practice: <Practice me={me} />, roles: <Roles mine={me.user.role as Role} />, activity: <Log />, services: <ServicesTab /> }[tab]}
    </>
  );
}

function Account({ me }: { me: Me }) {
  const [change, { isLoading, error }] = api.usePasswordMutation();
  const { values, text, set } = useForm({ old: "", password: "" });
  return (
    <>
      <PageHead title="Your account" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="You"><Person name={me.user.name} sub={me.user.email} /><p className="mt-4 text-sm text-soft">{ROLES[me.user.role as Role].name}. {ROLES[me.user.role as Role].about}. The owner of the practice can change this.</p></Panel>
        <Panel title="Password" note="A new one signs out your other devices.">
          <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await change(values))) { toast.success("Your password is changed"); set("old", ""); set("password", ""); } }}>
            <input type="text" autoComplete="username" value={me.user.email} readOnly hidden />
            <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(error, "old")} {...text("old")} />
            <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
            {otherError(error, ["old", "password"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["old", "password"])}</p>}
            <SubmitButton busy={isLoading} className="justify-self-start">Change the password</SubmitButton>
          </form>
        </Panel>
      </div>
    </>
  );
}

const ROLE_OPTIONS = picks(ROLES);
function People({ me }: { me: Me }) {
  const q = api.usePeopleQuery();
  const [change, { isLoading }] = api.useChangePersonMutation();
  const [drop] = api.useDropInviteMutation();
  const [inviting, setInviting] = useState(false);
  return (
    <>
      <PageHead title="Who can sign in" note="People with an account. Staff without one are in the staff list."><Button size="lg" onClick={() => setInviting(true)}><Plus />Invite somebody</Button></PageHead>
      <Load q={q}>
        {({ people, invites }) => (
          <div className="grid gap-4">
            <ul className="overflow-hidden rounded-xl border bg-sheet">
              {people.map((u) => (
                <li key={u.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-3 text-sm last:border-0 sm:px-4", !u.active && "opacity-60")}>
                  <Person name={u.name.replace("Dr. ", "")} sub={u.email} className="min-w-0 flex-1 basis-60" />
                  <span className="text-xs text-soft max-lg:hidden">{u.lastSeen ? `seen ${ago(u.lastSeen)}` : "never signed in"}</span>
                  {u.id === me.user.id ? <span className="flex items-center gap-2"><Tag>{ROLES[u.role as Role].name}</Tag><Tag tone="good">You</Tag></span> : (
                    <span className="flex items-center gap-2">
                      <Select value={u.role} disabled={isLoading || !u.active} items={ROLE_OPTIONS} onValueChange={(v) => act(change({ id: u.id, role: String(v), active: u.active }), `${u.name} has a new role: ${ROLES[String(v) as Role].name.toLowerCase()}`)}>
                        <SelectTrigger aria-label={`Role of ${u.name}`} className="h-9! w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button variant={u.active ? "ghost" : "outline"} disabled={isLoading} onClick={() => act(change({ id: u.id, role: u.role, active: !u.active }), u.active ? `${u.name} can’t sign in any more` : `${u.name} can sign in again`)}>{u.active ? "Lock out" : "Let in"}</Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {invites.length > 0 && <Panel title="Open invitations"><ul className="divide-y text-sm">{invites.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"><span className="min-w-0"><span className="block truncate font-medium">{i.email}</span><span className="text-xs text-soft">{ROLES[i.role as Role].name}, invited by {i.invitedBy}, ends {ago(i.expires)}</span></span><Button variant="ghost" size="icon" aria-label={`Withdraw the invitation of ${i.email}`} onClick={() => act(drop(i.id), "Withdrawn")}><Trash2 /></Button></li>)}</ul></Panel>}
          </div>
        )}
      </Load>
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </>
  );
}
function InviteDialog({ onClose }: { onClose: () => void }) {
  const [send, { isLoading, error, data }] = api.useSendInviteMutation();
  const { values, set, text } = useForm({ email: "", role: "FRONT_DESK" });
  const link = data ? `${window.location.origin}/invite/${data.token}` : "";
  if (data) {
    return (
      <FormDialog open last onClose={onClose} title="Send this link" note={`Suture does not send emails. Give the link to ${data.email} yourself. It is shown only now.`} submit="Done" busy={false} onSubmit={onClose}>
        <div className="flex items-end gap-2"><TextField label="Link" readOnly value={link} className="flex-1" onFocus={(e) => e.target.select()} /><Button type="button" size="lg" variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Copied"), () => toast.error("Select the link and copy it by hand."))}><Copy />Copy</Button></div>
      </FormDialog>
    );
  }
  return (
    <FormDialog open onClose={onClose} title="Invite somebody" submit="Make the link" busy={isLoading} error={otherError(error, ["email", "role"])} onSubmit={() => void send(values)}>
      <TextField label="Email" type="email" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <PickField label="Role" value={values.role} onChange={(v) => set("role", v)} options={ROLE_OPTIONS} hint={`${ROLES[values.role as Role].about}.`} error={errorOf(error, "role")} />
    </FormDialog>
  );
}

function Practice({ me }: { me: Me }) {
  const o = me.organization;
  const [save, { isLoading, error }] = api.useSavePracticeMutation();
  const { values, text } = useForm({ name: o.name, phone: o.phone, timezone: o.timezone });
  return (
    <>
      <PageHead title="The practice" />
      <Panel className="max-w-xl">
        <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await save(values))) toast.success("Saved"); }}>
          <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
          <TextField label="Phone" type="tel" error={errorOf(error, "phone")} {...text("phone")} />
          <TextField label="Time zone" readOnly value={o.timezone.replaceAll("_", " ")} hint="All clinics run on this clock. Change CLINIC_TIMEZONE in the file .env and start Suture again." />
          {otherError(error, ["name", "phone"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["name", "phone"])}</p>}
          <SubmitButton busy={isLoading} className="justify-self-start">Save</SubmitButton>
        </form>
      </Panel>
    </>
  );
}

function Roles({ mine }: { mine: Role }) {
  const roles = Object.keys(ROLES) as Role[];
  const mark = { edit: <><Check className="mx-auto size-4.5 text-good" aria-hidden /><span className="sr-only">Sees and changes</span></>, view: <span className="text-xs text-soft">reads</span>, none: <><Minus className="mx-auto size-4 text-quiet" aria-hidden /><span className="sr-only">No</span></> };
  return (
    <>
      <PageHead title="What each role may do" note="A check means see and change. The server checks every request against the same table." />
      <div className="overflow-x-auto rounded-xl border bg-sheet p-4" tabIndex={0} role="region" aria-label="Rights by role">
        <table className="w-full min-w-[40rem] text-sm">
          <thead><tr className="text-left text-xs text-soft"><th scope="col" className="py-2 font-medium">Part</th>{roles.map((r) => <th key={r} scope="col" className={cn("px-2 py-2 text-center font-medium", r === mine && "rounded-t-lg bg-mint text-ink")}>{ROLES[r].name}{r === mine && ", you"}</th>)}</tr></thead>
          <tbody>{(Object.keys(AREAS) as Area[]).map((a) => <tr key={a} className="border-t"><th scope="row" className="py-3 text-left font-medium">{AREAS[a]}</th>{roles.map((r) => <td key={r} className={cn("px-2 text-center", r === mine && "bg-mint")}>{mark[RIGHTS[r][a] ?? "none"]}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

const PARTS: Record<string, string> = { identity: "People and sign-in", care: "Patients and notes", schedule: "Calendar, staff, clinics", billing: "Billing", insights: "Findings and reports" };
function Log() {
  const { typed, setTyped, calm } = useSearchText();
  const [service, setService] = useParam("service", "");
  const filter = calm + service;
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const q = api.useActivityQuery({ q: calm, service, page });
  return (
    <>
      <PageHead title="Who did what" note="Every change in every part of Suture. When Suture did something by itself, the line says so." />
      <div className="mb-3 flex flex-wrap gap-2"><SearchField label="Person or word" className="min-w-52 flex-1 sm:max-w-sm" value={typed} onChange={setTyped} /><Filter label="Part" value={service} onChange={setService} options={Object.entries(PARTS).map(([value, label]) => ({ value, label }))} all="Every part" /></div>
      <Load q={q}>{({ lines, pages }) => lines.length ? <><LogList lines={lines} /><Pager page={page} pages={pages} onChange={(p) => setAt({ filter, page: p })} /></> : <Empty title="Nothing matches" />}</Load>
    </>
  );
}
function LogList({ lines }: { lines: LogLine[] }) {
  const days = [...new Set(lines.map((l) => dayOf(l.at)))];
  return <div className="grid gap-5">{days.map((d) => { const own = lines.filter((l) => dayOf(l.at) === d); return <section key={d}><h2 className="mb-2 text-sm font-semibold">{dayName(own[0].at)}</h2><ul className="overflow-hidden rounded-xl border bg-sheet">{own.map((l) => <li key={l.id} className="flex gap-4 border-b px-4 py-2.5 text-sm last:border-0"><span className="figure w-18 shrink-0 text-soft">{clock(l.at)}</span><span className="min-w-0"><span className="font-medium">{l.actor || "Suture"}</span> {l.target ? <Link href={targetPage(l.target)} className="ring-focus rounded-sm underline decoration-quiet underline-offset-4 hover:decoration-ink">{readDays(l.text)}</Link> : readDays(l.text)}</span></li>)}</ul></section>; })}</div>;
}

function ServicesTab() {
  const q = api.useServicesQuery(undefined, { pollingInterval: 5000, skipPollingIfUnfocused: true });
  return (
    <Load q={q} rows={2}>
      {(d) => {
        const ok = d.services.filter((s) => s.ok).length;
        return (
          <>
            <PageHead title={ok === d.services.length ? "All services answer" : `${d.services.length - ok} of ${d.services.length} services don’t answer`} note={`The gateway is up since ${ago(d.since)}. It asks every service over gRPC, again every few seconds.`} />
            <Panel className="mb-4"><ServiceMap d={d} /></Panel>
            <div className="grid gap-4 md:grid-cols-3">
              <Tool icon={BookOpen} title="API docs" href={d.links.docs} action="Open Swagger">Every address of the gateway with its fields and answers. You can try them there.</Tool>
              <Tool icon={Waypoints} title="Traces" href={d.links.traces} action="Open Jaeger" off="Set TRACES_URL to link it here.">The way of one request through all services, with the time each step took.</Tool>
              <Tool icon={Activity} title="Spring Boot Admin" href={d.links.monitor} action="Open the monitor" off="Set MONITOR_URL to link it here.">Health, memory, threads, log levels and settings of every running service.</Tool>
            </div>
          </>
        );
      }}
    </Load>
  );
}
function Tool({ icon, title, href, action, off, children }: { icon: typeof BookOpen; title: string; href: string; action: string; off?: string; children: React.ReactNode }) {
  return <Panel icon={icon} title={title} className="flex flex-col"><p className="text-sm text-soft">{children}</p><div className="mt-auto pt-4">{href ? <Button variant="outline" nativeButton={false} render={<a href={href} target="_blank" rel="noreferrer" />}>{action}<ExternalLink /></Button> : <p className="text-sm">{off}</p>}</div></Panel>;
}

/** The gateway on the left, and a thread to each service. */
function ServiceMap({ d }: { d: Services }) {
  const middle = Math.floor((d.services.length - 1) / 2);
  return (
    <div className="grid items-center sm:grid-cols-[13rem_1fr]">
      <div className="rounded-lg border border-green bg-mint p-4 max-sm:mb-3"><p className="font-semibold">Gateway</p><p className="text-sm text-soft">REST, sign-in and live events for the browser</p></div>
      <ul className="grid">
        {d.services.map((s, i) => (
          <li key={s.name} className="relative flex items-center py-1">
            <span aria-hidden className={cn("stitch-down absolute left-8 w-0.5 text-green max-sm:hidden", i === 0 ? "top-1/2 bottom-0" : i === d.services.length - 1 ? "top-0 bottom-1/2" : "inset-y-0")} />
            {i === middle && <span aria-hidden className="absolute left-0 h-0.5 w-8 stitch text-green max-sm:hidden" />}
            <span aria-hidden className={cn("stitch ml-8 h-0.5 w-8 shrink-0 max-sm:hidden", s.ok ? "text-green" : "text-bad")} />
            <div className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-lg border px-4 py-3 text-sm", !s.ok && "border-bad bg-bad-soft")}>
              {!s.ok && <CircleX className="size-4 shrink-0 text-bad-ink" aria-hidden />}
              <span className="min-w-0 flex-1"><span className="block font-medium capitalize">{s.name}</span><span className="block truncate text-xs text-soft">{s.about}</span></span>
              <span className="figure text-soft">{s.ok ? `${s.ms} ms` : "no answer"}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
