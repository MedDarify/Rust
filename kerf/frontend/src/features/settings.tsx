"use client";

import { BookOpen, Check, CircleX, Copy, ExternalLink, Laptop, Minus, Plus, Telescope, Trash2, Waypoints } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Choices, Empty, Filter, Load, PageHead, Pager, Panel, Person, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useCan, useParam, useSearchText } from "@/lib/hooks";
import { AREAS, picks, ROLES } from "@/lib/names";
import { type Tab, TABS } from "@/lib/tabs";
import { ago } from "@/lib/time";
import type { Area, Me, Role, Services } from "@/lib/types";
import { api } from "@/store/api";

const ADMIN: Tab[] = ["people", "company", "activity", "services"];

export function Settings({ tab }: { tab: Tab }) {
  const can = useCan();
  const { data: me } = api.useMeQuery();
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => can("admin") || !ADMIN.includes(t));
  if (!me) return null;
  return (
    <>
      <PageHead title="Settings" />
      <nav aria-label="Settings" className="mb-5 overflow-x-auto border-b [scrollbar-width:none]"><ul className="flex gap-6">{tabs.map((t) => <li key={t}><Link href={`/app/settings/${t}`} aria-current={t === tab ? "page" : undefined} className={cn("-mb-px flex h-10 items-center rounded-t-sm border-b-2 text-sm whitespace-nowrap outline-none focus-visible:bg-well", t === tab ? "border-ink font-medium" : "border-transparent text-soft hover:text-ink")}>{TABS[t]}</Link></li>)}</ul></nav>
      {!tabs.includes(tab) ? <Empty title="Not part of your role">Ask an admin when you need this page.</Empty> : { account: <Account me={me} />, people: <People me={me} />, company: <Company me={me} />, roles: <Roles />, activity: <Log />, services: <ServicesTab /> }[tab]}
    </>
  );
}

function Account({ me }: { me: Me }) {
  const [save, saving] = api.useSaveMeMutation();
  const [change, changing] = api.usePasswordMutation();
  const sessions = api.useSessionsQuery();
  const [end, { isLoading }] = api.useEndSessionMutation();
  const mine = useForm({ name: me.user.name, title: me.user.title });
  const pass = useForm({ current: "", next: "" });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="You" note={`${me.user.email}, ${ROLES[me.user.role as Role].name.toLowerCase()}`}>
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await save(mine.values))) toast.success("Saved"); }}>
          <TextField label="Name" autoComplete="name" error={errorOf(saving.error, "name")} {...mine.text("name")} />
          <TextField label="Title" hint="What you do here" error={errorOf(saving.error, "title")} {...mine.text("title")} />
          {otherError(saving.error, ["name", "title"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(saving.error, ["name", "title"])}</p>}
          <SubmitButton busy={saving.isLoading} className="justify-self-start">Save</SubmitButton>
        </form>
      </Panel>
      <Panel title="Password" note="A new one signs out your other devices.">
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await change(pass.values))) { toast.success("Your password is changed"); pass.set("current", ""); pass.set("next", ""); } }}>
          <input type="hidden" autoComplete="username" value={me.user.email} readOnly />
          <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(changing.error, "current")} {...pass.text("current")} />
          <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(changing.error, "next")} {...pass.text("next")} />
          {otherError(changing.error, ["current", "next"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(changing.error, ["current", "next"])}</p>}
          <SubmitButton busy={changing.isLoading} className="justify-self-start">Change the password</SubmitButton>
        </form>
      </Panel>
      <Panel title="Your devices" className="lg:col-span-2">
        <Load q={sessions} rows={1}>
          {({ sessions: list }) => <ul className="text-sm">{list.map((s) => <li key={s.id} className="flex items-center gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0"><span aria-hidden className="grid size-9 place-items-center rounded-full bg-well"><Laptop className="size-4" /></span><span className="min-w-0 flex-1"><span className="block font-medium">{s.device || "Unknown device"}</span><span className="text-xs text-soft">used {ago(s.lastUsed)}, signed in {ago(s.createdAt)}</span></span>{s.current ? <Tag tone="good">This one</Tag> : <Button variant="outline" disabled={isLoading} onClick={() => act(end(s.id), "Signed out")}>Sign out</Button>}</li>)}</ul>}
        </Load>
      </Panel>
    </div>
  );
}

const ROLE_OPTIONS = picks(ROLES);
function People({ me }: { me: Me }) {
  const people = api.usePeopleQuery();
  const invites = api.useInvitesQuery();
  const [change, { isLoading }] = api.useChangePersonMutation();
  const [drop] = api.useDropInviteMutation();
  const [inviting, setInviting] = useState(false);
  return (
    <div className="grid gap-4">
      <Panel title="People" action={<Button onClick={() => setInviting(true)}><Plus />Invite somebody</Button>}>
        <Load q={people} rows={1}>
          {({ users }) => (
            <ul className="text-sm">
              {users.map((u) => (
                <li key={u.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 first:pt-0 last:border-0 last:pb-0", !u.active && "opacity-60")}>
                  <Person name={u.name} sub={`${u.title ? `${u.title}, ` : ""}${u.email}`} className="min-w-0 flex-1 basis-60" />
                  <span className="text-xs text-soft max-lg:hidden">{u.lastSeen ? `seen ${ago(u.lastSeen)}` : "never signed in"}</span>
                  {u.id === me.user.id ? <span className="flex items-center gap-2"><Tag>{ROLES[u.role as Role].name}</Tag><Tag tone="good">You</Tag></span> : (
                    <span className="flex items-center gap-2">
                      <Select value={u.role} disabled={isLoading || !u.active} items={ROLE_OPTIONS} onValueChange={(v) => act(change({ id: u.id, role: String(v) as Role }), `${u.name} is now ${ROLES[String(v) as Role].name.toLowerCase()}`)}>
                        <SelectTrigger aria-label={`Role of ${u.name}`} className="w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button variant={u.active ? "ghost" : "outline"} disabled={isLoading} onClick={() => act(change({ id: u.id, active: !u.active }), u.active ? `${u.name} can’t sign in any more` : `${u.name} can sign in again`)}>{u.active ? "Lock out" : "Let in"}</Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Load>
      </Panel>
      {invites.data && invites.data.invites.length > 0 && <Panel title="Open invitations"><ul className="text-sm">{invites.data.invites.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0"><span className="min-w-0"><span className="block truncate font-medium">{i.email}</span><span className="text-xs text-soft">{ROLES[i.role as Role].name}, invited by {i.invitedBy}, ends {ago(i.expiresAt)}</span></span><Button variant="ghost" size="icon" aria-label={`Withdraw the invitation of ${i.email}`} onClick={() => act(drop(i.id), "Withdrawn")}><Trash2 /></Button></li>)}</ul></Panel>}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </div>
  );
}
function InviteDialog({ onClose }: { onClose: () => void }) {
  const [send, { isLoading, error, data }] = api.useSendInviteMutation();
  const { values, set, text } = useForm({ email: "", role: "OPERATOR" });
  const link = data ? `${window.location.origin}/invite/${data.token}` : "";
  if (data) {
    return (
      <FormDialog open last onClose={onClose} title="Send this link" note={`Kerf does not send emails. Give the link to ${data.invite.email} yourself. It is shown only now.`} submit="Done" busy={false} onSubmit={onClose}>
        <div className="flex items-end gap-2"><TextField label="Link" readOnly value={link} className="flex-1" onFocus={(e) => e.target.select()} /><Button type="button" size="lg" variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Copied"), () => toast.error("Select the link and copy it by hand."))}><Copy />Copy</Button></div>
      </FormDialog>
    );
  }
  return (
    <FormDialog open onClose={onClose} title="Invite somebody" submit="Make the link" busy={isLoading} error={otherError(error, ["email", "role"])} onSubmit={() => void send({ email: values.email, role: values.role as Role })}>
      <TextField label="Email" type="email" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <PickField label="Role" value={values.role} onChange={(v) => set("role", v)} options={ROLE_OPTIONS} hint={`${ROLES[values.role as Role].about}.`} error={errorOf(error, "role")} />
    </FormDialog>
  );
}

function Company({ me }: { me: Me }) {
  const [save, { isLoading, error }] = api.useSaveCompanyMutation();
  const { values, text } = useForm({ name: me.company.name, city: me.company.city });
  return (
    <Panel title="Company" className="max-w-xl">
      <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await save(values))) toast.success("Saved"); }}>
        <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
        <TextField label="City" error={errorOf(error, "city")} {...text("city")} />
        <TextField label="Time zone" readOnly value={me.company.timezone.replaceAll("_", " ")} hint="Every service plans on this clock. Change COMPANY_TIMEZONE in .env and start Kerf again." />
        {otherError(error, ["name", "city"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["name", "city"])}</p>}
        <SubmitButton busy={isLoading} className="justify-self-start">Save</SubmitButton>
      </form>
    </Panel>
  );
}

function Roles() {
  const q = api.useRolesQuery();
  const mark = { edit: <><Check className="mx-auto size-4.5 text-good" aria-hidden /><span className="sr-only">Changes</span></>, view: <span className="text-xs text-soft">reads</span>, none: <><Minus className="mx-auto size-4 text-quiet" aria-hidden /><span className="sr-only">No</span></> };
  return (
    <Panel title="What each role may do" note="A check means see and change. The server uses this same table.">
      <Load q={q} rows={1}>
        {({ areas, roles }) => (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Rights by role">
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="text-left text-xs text-soft"><th scope="col" className="py-2 font-medium">Part</th>{roles.map((r) => <th key={r.role} scope="col" className="px-2 py-2 text-center font-medium">{ROLES[r.role].name}</th>)}</tr></thead>
              <tbody>{areas.map((a) => <tr key={a} className="border-t"><th scope="row" className="py-3 text-left font-medium">{AREAS[a]}</th>{roles.map((r) => <td key={r.role} className="px-2 text-center">{mark[r.can[a]]}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </Load>
    </Panel>
  );
}

function Log() {
  const { typed, setTyped, calm } = useSearchText();
  const [area, setArea] = useParam<Area | "">("area", "");
  const [page, setPage] = useState(0);
  const q = api.useActivityQuery({ q: calm, area, page });
  return (
    <Panel title="Activity" note="Who did what, in every service. When an agent did it, the line says so." action={<Filter label="Part" value={area} onChange={(v) => { setArea(v as Area | ""); setPage(0); }} options={picks(AREAS)} all="Every part" />}>
      <SearchField label="Person, number or word" className="mb-4 max-w-sm" value={typed} onChange={(v) => { setTyped(v); setPage(0); }} />
      <Load q={q} rows={2}>{({ events, total }) => <><LogList lines={events} empty="Nothing matches." /><Pager page={page} pages={Math.ceil(total / 40)} onChange={setPage} /></>}</Load>
    </Panel>
  );
}

const LINE = "stroke-quiet";
/** The services as they stand: who talks to whom, and how quickly each one answers. */
function ServicesTab() {
  const q = api.useServicesQuery(undefined, { pollingInterval: 5000, skipPollingIfUnfocused: true });
  const [view, setView] = useParam<"map" | "list">("view", "map", ["map", "list"]);
  return (
    <Load q={q} rows={2}>
      {(d) => (
        <div className="grid gap-4">
          <Panel title="Services" icon={Waypoints} note={`${d.services.filter((s) => s.ok).length} of ${d.services.length} answer. The numbers are the gateway’s calls since ${ago(d.since)}.`} action={<Choices className="max-md:hidden" label="View" value={view} onChange={setView} options={[{ value: "map", label: "Map" }, { value: "list", label: "List" }]} />}>
            {view === "map" && <div className="max-md:hidden"><ServiceMap d={d} /></div>}
            <div className={view === "map" ? "md:hidden" : undefined}>
              <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-sm"><thead><tr className="text-left text-xs text-soft">{["Service", "Address", "Health check", "Calls", "Failed", "Average"].map((h, i) => <th key={h} scope="col" className={cn("py-2 font-medium", i > 1 && "text-right")}>{h}</th>)}</tr></thead><tbody>{d.services.map((s) => <tr key={s.name} className="border-t"><th scope="row" className="py-3 text-left font-medium capitalize">{s.name}<span className="block text-xs font-normal text-soft normal-case">{s.does}</span></th><td className="text-soft">{s.address}</td><td className="text-right">{s.ok ? <Tag tone="good">{s.ms} ms</Tag> : <Tag tone="bad">No answer</Tag>}</td><td className="figure text-right">{count(s.calls)}</td><td className="figure text-right">{count(s.failed)}</td><td className="figure text-right">{s.average} ms</td></tr>)}</tbody></table></div>
            </div>
          </Panel>
          <div className="grid gap-4 md:grid-cols-3">
            <Tool icon={BookOpen} title="API docs" href={d.links.docs} action="Open Swagger">Every address of the gateway, with its fields and answers. You can try them there.</Tool>
            <Tool icon={Waypoints} title="Traces" href={d.links.traces} action="Open Jaeger" off="Set JAEGER_URL to link it here.">The way of one request through all services, with the time each step took.</Tool>
            <Tool icon={Telescope} title="Nest Observe" href={d.links.observe ? "https://observe.nestjs.com" : null} action="Open Observe" off="Off. Put your OBSERVE_APP_KEY and OBSERVE_APP_SECRET in .env to switch it on.">Errors, slow routes and slow queries of all services, from the makers of NestJS.</Tool>
          </div>
        </div>
      )}
    </Load>
  );
}
function Tool({ icon, title, href, action, off, children }: { icon: typeof BookOpen; title: string; href: string | null; action: string; off?: string; children: React.ReactNode }) {
  return <Panel icon={icon} title={title} className="flex flex-col"><p className="text-sm text-soft">{children}</p><div className="mt-auto pt-4">{href ? <Button variant="outline" nativeButton={false} render={<a href={href} target="_blank" rel="noreferrer" />}>{action}<ExternalLink /></Button> : <p className="text-sm">{off}</p>}</div></Panel>;
}

/* Which services ask each other over gRPC. Agents asks all, sales plans work, production takes material, everyone writes the log. */
const SPOTS: Record<string, [x: number, y: number]> = { production: [160, 215], supply: [500, 215], sales: [840, 215], agents: [330, 340], identity: [670, 340] };
const CALLS: [string, string][] = [["sales", "supply"], ["production", "supply"], ["agents", "production"], ["agents", "supply"]];
function ServiceMap({ d }: { d: Services }) {
  const spot = (name: string) => SPOTS[name] ?? [500, 215];
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Map of the services">
      <div className="relative mx-auto h-[25.5rem] w-[62.5rem] max-w-none">
        <svg viewBox="0 0 1000 408" aria-hidden className="absolute inset-0">
          {Object.values(SPOTS).map(([x, y]) => <path key={`${x}${y}`} d={`M500 100 C 500 160, ${x} 120, ${x} ${y - 34}`} fill="none" strokeWidth="1.5" className={LINE} />)}
          {CALLS.map(([a, b]) => { const [[x1, y1], [x2, y2]] = [spot(a), spot(b)]; return <path key={a + b} d={y1 === y2 ? `M${x1} ${y1} L${x2} ${y2}` : `M${x1} ${y1 - 34} L${x2} ${y2 + 34}`} strokeWidth="1.5" strokeDasharray="4 5" className={LINE} />; })}
        </svg>
        <Box x={500} y={66} name="Gateway" text="REST and live events" />
        {d.services.map((s) => { const [x, y] = spot(s.name); return <Box key={s.name} x={x} y={y} name={s.name} text={s.ok ? `${s.ms} ms, ${plural(s.calls, "call")}` : "no answer"} bad={!s.ok} />; })}
        <p className="absolute top-0 left-0 max-w-56 text-xs text-soft">Solid lines are calls of the gateway, dashed ones go from service to service. All of them are gRPC. Every service also writes to the log in Identity.</p>
      </div>
    </div>
  );
}
function Box({ x, y, name, text, bad }: { x: number; y: number; name: string; text: string; bad?: boolean }) {
  return <div style={{ left: x, top: y }} className={cn("absolute flex w-52 -translate-1/2 items-center gap-3 rounded-xl border bg-sheet p-3 text-sm", bad && "border-bad bg-bad-soft")}>{bad ? <CircleX className="size-4 shrink-0 text-bad-ink" aria-hidden /> : <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-lime-deep" />}<span className="min-w-0"><span className="block font-medium capitalize">{name}</span><span className="figure block truncate text-xs text-soft">{text}</span></span></div>;
}
