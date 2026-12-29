"use client";

import { Activity, BookOpen, Building2, CircleCheck, CircleX, Contrast, Copy, ExternalLink, type LucideIcon, Moon, Plus, Rabbit, Sun, SunMoon, Trash2, UserRound, Users, Waypoints } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { AgentMark, AGENTS } from "@/components/agents/parts";
import { Card, Choices, Load, Panel, Person, Steps, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { act } from "@/lib/act";
import { useCan, useNow } from "@/lib/hooks";
import { LEVELS, picks, ROLES } from "@/lib/names";
import { type Tab, TABS } from "@/lib/tabs";
import { ago } from "@/lib/time";
import type { Me, Person as Somebody, Role } from "@/lib/types";
import { api } from "@/store/api";
import { Skill } from "./agent";

const ICONS: Record<Tab, LucideIcon> = { account: UserRound, company: Building2, people: Users, agents: Contrast, system: Activity };

export function Settings({ tab }: { tab: Tab }) {
  const { data: me } = api.useMeQuery();
  return (
    <Page crumbs={[{ name: "Settings", href: "/app/settings/account" }, { name: TABS[tab] }]} title="Settings">
      <div className="grid items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="rounded-2xl bg-panel p-1.5 max-lg:overflow-x-auto max-lg:[scrollbar-width:none]">
          <ul className="flex gap-0.5 lg:grid">{(Object.keys(TABS) as Tab[]).map((t) => { const Icon = ICONS[t]; return <li key={t}><Link href={`/app/settings/${t}`} aria-current={t === tab ? "page" : undefined} className={cn("ring-focus flex h-10 items-center gap-2.5 rounded-xl px-3 text-[0.8125rem] whitespace-nowrap", t === tab ? "bg-sheet font-medium shadow-sm dark:bg-line" : "text-soft hover:text-ink")}><Icon className="size-4" aria-hidden />{TABS[t]}</Link></li>; })}</ul>
        </nav>
        {me && <div className="min-w-0">{{ account: <Account me={me} />, company: <CompanyTab me={me} />, people: <PeopleTab me={me} />, agents: <AgentsTab />, system: <SystemTab /> }[tab]}</div>}
      </div>
    </Page>
  );
}

const LOOKS = [{ value: "light", label: <><Sun className="size-3.5" aria-hidden />Light</> }, { value: "dark", label: <><Moon className="size-3.5" aria-hidden />Dark</> }, { value: "system", label: <><SunMoon className="size-3.5" aria-hidden />Like the computer</> }];
function Account({ me }: { me: Me }) {
  const [change, { isLoading, error }] = api.usePasswordMutation();
  const { values, text, set } = useForm({ old: "", password: "" });
  const { theme, setTheme } = useTheme();
  const role = ROLES[me.user.role as Role];
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="grid gap-4">
        <Panel title="You"><Card><Person name={me.user.name} sub={me.user.email} /><p className="mt-3 border-t pt-3 text-[0.8125rem] text-soft"><span className="font-medium text-ink">{role.name}.</span> {role.about}. The owner of the company can change this.</p></Card></Panel>
        <Panel title="Look" note="Saved on this device"><Choices label="Look" value={theme ?? "light"} onChange={setTheme} options={LOOKS} className="bg-well" /></Panel>
      </div>
      <Panel title="Password" note="A new one signs you out on all other devices.">
        <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await change(values))) { toast.success("Your password is changed"); set("old", ""); set("password", ""); } }}>
          <input type="text" autoComplete="username" value={me.user.email} readOnly hidden />
          <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(error, "old")} {...text("old")} />
          <TextField label="New password" type="password" autoComplete="new-password" hint="At least 10 characters" error={errorOf(error, "password")} {...text("password")} />
          {otherError(error, ["old", "password"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["old", "password"])}</p>}
          <SubmitButton busy={isLoading} className="justify-self-start">Change the password</SubmitButton>
        </form>
      </Panel>
    </div>
  );
}

function CompanyTab({ me }: { me: Me }) {
  const can = useCan();
  const [save, { isLoading, error }] = api.useSaveCompanyMutation();
  const { values, text } = useForm({ name: me.company.name, city: me.company.city });
  return (
    <Panel title="The company" note="The name stands on papers, messages and tracking pages." className="max-w-xl">
      <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await save({ ...me.company, ...values }))) toast.success("Saved"); }}>
        <fieldset disabled={!can("people")} className="grid gap-4">
          <TextField label="Name" error={errorOf(error, "name")} {...text("name")} />
          <TextField label="Town" error={errorOf(error, "city")} {...text("city")} />
          <TextField label="Clock" readOnly value={me.company.timezone.replaceAll("_", " ")} hint="All times in the app run on this clock. To change it, set COMPANY_TIMEZONE in the file .env and start Waybill again." />
        </fieldset>
        {otherError(error, ["name", "city"]) && <p role="alert" className="text-sm text-bad-ink">{otherError(error, ["name", "city"])}</p>}
        {can("people") ? <SubmitButton busy={isLoading} className="justify-self-start">Save</SubmitButton> : <p className="text-[0.8125rem] text-soft">Only the owner can change this.</p>}
      </form>
    </Panel>
  );
}

const ROLE_OPTIONS = picks(ROLES);
const DOES: [string, Role[]][] = [["Plan loads, drivers and routes", ["OWNER", "DISPATCH"]], ["Close cases, write messages", ["OWNER", "DISPATCH", "CUSTOMERS"]], ["Change customers", ["OWNER", "CUSTOMERS"]], ["Change trucks and drivers", ["OWNER", "FLEET"]], ["Add papers, answer the agents", ["OWNER", "DISPATCH", "FLEET", "CUSTOMERS"]], ["Set what agents may do", ["OWNER"]], ["Invite people", ["OWNER"]]];
function PeopleTab({ me }: { me: Me }) {
  const q = api.usePeopleQuery();
  const can = useCan();
  const now = useNow();
  const [drop] = api.useDropInviteMutation();
  const [inviting, setInviting] = useState(false);
  return (
    <div className="grid gap-4">
      <Panel title="People with an account" action={can("people") && <Button size="sm" onClick={() => setInviting(true)}><Plus />Invite somebody</Button>}>
        <Load q={q} rows={2}>
          {({ people, invites }) => (
            <>
              <ul className="overflow-hidden rounded-xl bg-sheet">{people.map((p) => <PersonRow key={p.id} person={p} me={me} may={can("people")} seen={p.seenAt && now ? `seen ${ago(p.seenAt, now)}` : "not signed in so far"} />)}</ul>
              {invites.length > 0 && <><h3 className="mt-5 mb-2 text-[0.8125rem] font-medium">Open invitations</h3><ul className="overflow-hidden rounded-xl bg-sheet">{invites.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 border-b px-3.5 py-2.5 text-[0.8125rem] last:border-0"><span className="min-w-0"><span className="block truncate font-medium">{i.email}</span><span className="text-xs text-soft">{ROLES[i.role as Role].name}{now ? `, the link ends ${ago(i.expiresAt, now)}` : ""}</span></span>{can("people") && <Button variant="ghost" size="icon-sm" aria-label={`Take back the invitation for ${i.email}`} onClick={() => act(drop(i.id), "The invitation is taken back")}><Trash2 /></Button>}</li>)}</ul></>}
            </>
          )}
        </Load>
      </Panel>
      <Panel title="What each role may do" note="Everybody sees everything. This is about changing things, and the server checks every request.">
        <div role="region" aria-label="Rights by role" tabIndex={0} className="ring-focus overflow-x-auto rounded-xl bg-sheet p-2">
          <table className="w-full min-w-[42rem] text-[0.8125rem]">
            <thead><tr className="text-xs text-soft"><th scope="col" className="px-2 py-2.5 text-left font-medium">Task</th>{ROLE_OPTIONS.map((r) => <th key={r.value} scope="col" className={cn("px-2 py-2.5 font-medium", r.value === me.user.role && "text-brand-ink")}>{r.label}</th>)}</tr></thead>
            <tbody>{DOES.map(([name, who]) => <tr key={name} className="border-t"><th scope="row" className="px-2 py-2.5 text-left font-normal">{name}</th>{ROLE_OPTIONS.map((r) => <td key={r.value} className="px-2 text-center">{who.includes(r.value as Role) ? <><CircleCheck className="mx-auto size-4 text-good" aria-hidden /><span className="sr-only">Yes</span></> : <span className="text-soft"><span aria-hidden>–</span><span className="sr-only">No</span></span>}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </Panel>
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </div>
  );
}
function PersonRow({ person: p, me, may, seen }: { person: Somebody; me: Me; may: boolean; seen: string }) {
  const [change, { isLoading }] = api.useChangePersonMutation();
  return (
    <li className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3.5 py-3 text-[0.8125rem] last:border-0", !p.active && "opacity-65")}>
      <Person name={p.name} sub={p.email} className="min-w-0 flex-1 basis-56" />
      <span className="text-xs text-soft max-lg:hidden">{seen}</span>
      {p.id === me.user.id || !may ? <span className="flex items-center gap-1.5"><Tag>{ROLES[p.role as Role].name}</Tag>{p.id === me.user.id && <Tag tone="brand">You</Tag>}{!p.active && <Tag tone="warn">Locked out</Tag>}</span> : (
        <span className="flex items-center gap-2">
          <Select value={p.role} disabled={isLoading || !p.active} items={ROLE_OPTIONS} onValueChange={(v) => act(change({ id: p.id, role: String(v), active: p.active }), `${p.name} is ${ROLES[String(v) as Role].name.toLowerCase()} now`)}>
            <SelectTrigger aria-label={`Role of ${p.name}`} className="h-9! w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{ROLE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant={p.active ? "ghost" : "outline"} size="sm" disabled={isLoading} onClick={() => act(change({ id: p.id, role: p.role, active: !p.active }), p.active ? `${p.name} is signed out and cannot come in` : `${p.name} can sign in again`)}>{p.active ? "Lock out" : "Let in"}</Button>
        </span>
      )}
    </li>
  );
}
function InviteDialog({ onClose }: { onClose: () => void }) {
  const [send, { isLoading, error, data }] = api.useSendInviteMutation();
  const { values, set, text } = useForm({ email: "", role: "DISPATCH" });
  if (data) {
    const link = new URL(data.link ?? "", window.location.origin).toString();
    return (
      <FormDialog open last onClose={onClose} title="Send this link" note={`Waybill sends no emails. Give the link to ${data.email} yourself. It is shown only now.`} submit="Done" busy={false} onSubmit={onClose}>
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

/** Every task of every agent on one page. */
function AgentsTab() {
  return (
    <div className="grid gap-4">
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{LEVELS.map((l, i) => <li key={l.key} className="rounded-2xl bg-panel p-4"><Steps value={(i + 1) / 5} className="w-20" /><p className="mt-4 text-sm font-medium">{l.name}</p><p className="mt-0.5 text-[0.8125rem] text-soft">{l.note}</p></li>)}</ol>
      {Object.keys(AGENTS).map((key) => <AgentTasks key={key} agent={key} />)}
      <p className="text-[0.8125rem] text-soft">The limits for all agents, such as cold loads and spending, are on the <Link href="/app/agents" className="underline underline-offset-4">agents page</Link>.</p>
    </div>
  );
}
function AgentTasks({ agent }: { agent: string }) {
  const can = useCan();
  const q = api.useAgentQuery(agent.toLowerCase());
  return (
    <Panel title={<span className="flex items-center gap-2.5"><AgentMark agent={agent} />{AGENTS[agent].name}</span>} action={<Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/app/agents/${agent.toLowerCase()}`} />}>Open</Button>}>
      <Load q={q} rows={1}>{(d) => <ul className="grid grid-cols-1 gap-1.5">{d.capabilities.map((c) => <Skill key={`${c.key} ${c.level} ${c.guard}`} skill={c} may={can("agents")} />)}</ul>}</Load>
    </Panel>
  );
}

const ABOUT: Record<string, string> = { identity: "People, sign-in, log", freight: "Shipments, roads, customers, papers", fleet: "Drivers, trucks, services", desk: "Cases, rules, inbox", agents: "Six agents and their limits" };
function SystemTab() {
  const q = api.useHealthQuery(undefined, { pollingInterval: 5000, skipPollingIfUnfocused: true });
  return (
    <Load q={q} rows={2}>
      {(d) => {
        const down = d.services.filter((s) => !s.up).length;
        return (
          <div className="grid gap-4">
            <section className="rounded-2xl bg-night p-5 text-white sm:p-7">
              <h2 className="thin text-[1.75rem] leading-tight">{down ? `${down} of ${d.services.length} services do not answer` : "All services answer"}</h2>
              <p className="mt-1 text-[0.8125rem] text-night-soft">The gateway asks each one through RabbitMQ, again every five seconds.</p>
              <ol className="mt-6 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{d.services.map((s) => <li key={s.name} className="rounded-xl bg-[#232321] p-4"><p className="flex items-center justify-between text-sm font-medium capitalize">{s.name}{s.up ? <CircleCheck className="size-4 text-lime" aria-label="answers" /> : <CircleX className="size-4 text-[#ff9d8b]" aria-label="no answer" />}</p><p className="mt-1 min-h-9 text-xs text-night-soft">{ABOUT[s.name]}</p><p className="figure mt-3 text-[0.8125rem]">{s.up ? (s.ms < 1 ? "under 1 ms" : `${s.ms} ms`) : "no answer"}</p></li>)}</ol>
            </section>
            <div className="grid gap-4 md:grid-cols-3">
              <Tool icon={BookOpen} title="API" href="/api/docs/index.html" action="Open Swagger">Every address of the gateway with its fields and answers. You can try them there.</Tool>
              <Tool icon={Rabbit} title="Queues" href={d.queues} action="Open RabbitMQ">Every queue between the services, and the messages that could not be handled.</Tool>
              <Tool icon={Waypoints} title="Traces" href={d.traces} action="Open Jaeger">The way of one request through all services, with the time each step took.</Tool>
            </div>
          </div>
        );
      }}
    </Load>
  );
}
function Tool({ icon: Icon, title, href, action, children }: { icon: LucideIcon; title: string; href: string; action: string; children: React.ReactNode }) {
  return <Panel title={<span className="flex items-center gap-2"><Icon className="size-4" aria-hidden />{title}</span>} className="flex flex-col"><p className="mb-4 text-[0.8125rem] text-soft">{children}</p><div className="mt-auto">{href ? <Button variant="outline" size="sm" nativeButton={false} render={<a href={href} target="_blank" rel="noreferrer" />}>{action}<ExternalLink /></Button> : <p className="text-[0.8125rem]">Not set up on this server.</p>}</div></Panel>;
}
