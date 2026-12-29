"use client";

import { KeyRound, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { Choices, Empty, Load, PageHead, Pager, Panel, PersonMark, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { CopyField } from "@/components/shared/copy-field";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { Button } from "@/components/ui/button";
import { ago, day, fromCents, num, toCents } from "@/lib/format";
import { can, ROLES } from "@/lib/names";
import { useCan, useKeys, useLog, useMe, useSend, useTeam } from "@/lib/queries";
import type { Me, Role, Store } from "@/lib/types";

const TABS = [
  { id: "store", name: "Store" },
  { id: "you", name: "You" },
  { id: "team", name: "Team" },
  { id: "plan", name: "Plan" },
  { id: "api", name: "API keys" },
  { id: "log", name: "Work log" },
] as const;

export function SettingsPage() {
  const { tab } = useParams<{ tab: string }>();
  const me = useMe().data;
  if (!me) return null;
  return (
    <>
      <PageHead title="Settings" />
      <div className="grid items-start gap-x-8 gap-y-4 lg:grid-cols-[10rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:sticky lg:top-21 lg:grid">
          {TABS.map((t) => <Link key={t.id} href={`/app/settings/${t.id}`} aria-current={tab === t.id ? "page" : undefined} className={cn("flex h-9 shrink-0 items-center rounded-full px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset", tab === t.id ? "bg-ink font-medium text-page" : "text-soft hover:bg-secondary hover:text-ink")}>{t.name}</Link>)}
        </nav>
        <div className="max-w-3xl min-w-0">
          {tab === "store" && <StoreTab key={me.store.id} me={me} />}
          {tab === "you" && <YouTab me={me} />}
          {tab === "team" && <TeamTab me={me} />}
          {tab === "plan" && <PlanTab me={me} />}
          {tab === "api" && <ApiTab />}
          {tab === "log" && <LogTab />}
          {!TABS.some((t) => t.id === tab) && <Empty title="No such settings page" action={<Button variant="outline" nativeButton={false} render={<Link href="/app/settings/store" />}>Store settings</Button>} />}
        </div>
      </div>
    </>
  );
}

function StoreTab({ me }: { me: Me }) {
  const may = useCan("admin");
  const send = useSend({ quiet: true });
  const f = useForm({ name: me.store.name, prefix: me.store.order_prefix, goal: fromCents(me.store.goal_cents) });
  const goal = toCents(f.values.goal);
  return (
    <Panel title="Store" note={`Open since ${day(me.store.created_at)}`}>
      <form noValidate className="grid gap-5 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: "/store", method: "PATCH", body: { name: f.values.name, order_prefix: f.values.prefix, goal_cents: Number.isNaN(goal) ? 0 : goal } }, { onSuccess: () => toast.success("Store saved") }); }}>
        <TextField label="Name" disabled={!may} error={errorOf(send.error, "name")} {...f.text("name")} />
        <TextField label="Order prefix" disabled={!may} hint={`Orders look like ${f.values.prefix.toUpperCase() || "AB"}-1042`} error={errorOf(send.error, "order_prefix")} {...f.text("prefix")} />
        <TextField label="Weekly sales goal" before="$" inputMode="decimal" disabled={!may} error={errorOf(send.error, "goal_cents")} {...f.text("goal")} />
        {may ? <SubmitButton busy={send.isPending} className="justify-self-start">Save store</SubmitButton> : <p className="text-sm text-soft">Only admins change the store.</p>}
      </form>
    </Panel>
  );
}

function YouTab({ me }: { me: Me }) {
  const save = useSend({ quiet: true });
  const prefs = useSend();
  const pass = useSend({ quiet: true });
  const f = useForm({ name: me.user.name });
  const p = useForm({ current: "", password: "" });
  const setPref = (key: keyof Me["prefs"], v: boolean) => prefs.mutate({ path: "/auth/me", method: "PATCH", body: { prefs: { ...me.prefs, [key]: v } } });
  const shown = { ...me.prefs, ...(prefs.isPending ? (prefs.variables.body as { prefs: Me["prefs"] }).prefs : {}) };
  return (
    <div className="grid gap-4">
      <Panel title="You" note={`${me.user.email}, ${ROLES[me.role].name.toLowerCase()} of ${me.store.name}`}>
        <form noValidate className="grid gap-5 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); save.mutate({ path: "/auth/me", method: "PATCH", body: f.values }, { onSuccess: () => toast.success("Name saved") }); }}>
          <TextField label="Name" autoComplete="name" hint="This is the name you sign slips with." error={errorOf(save.error, "name")} {...f.text("name")} />
          <div className="rounded-lg bg-muted px-4 pt-2 pb-3"><p className="h-12 truncate border-b border-dotted border-current/50 font-pen text-[2.75rem] leading-none text-pen">{f.values.name}</p></div>
          <SubmitButton busy={save.isPending} className="justify-self-start">Save name</SubmitButton>
        </form>
      </Panel>
      <Panel title="Notifications" note="What the bell at the top tells you.">
        <div className="grid gap-5 sm:max-w-md">
          <SwitchField label="New slips to sign" checked={shown.slips} onChange={(v) => setPref("slips", v)} />
          <SwitchField label="Alerts" hint="Low stock, channel problems and many refunds of one product." checked={shown.alerts} onChange={(v) => setPref("alerts", v)} />
        </div>
      </Panel>
      <Panel title="Password" note="Changing it signs you out everywhere else.">
        <form noValidate className="grid gap-5 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); pass.mutate({ path: "/auth/password", body: p.values }, { onSuccess: () => { toast.success("Password changed"); p.set("current", ""); p.set("password", ""); } }); }}>
          <input type="text" name="username" autoComplete="username" value={me.user.email} readOnly hidden />
          <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(pass.error, "current")} {...p.text("current")} />
          <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(pass.error, "password")} {...p.text("password")} />
          {otherError(pass.error, ["current", "password"]) && <p role="alert" className="text-sm text-destructive">{pass.error?.message}</p>}
          <SubmitButton busy={pass.isPending} className="justify-self-start">Change password</SubmitButton>
        </form>
      </Panel>
    </div>
  );
}

const roleOptions = (mine: Role) => (Object.keys(ROLES) as Role[]).filter((r) => can(mine, r)).map((r) => ({ value: r, label: ROLES[r].name }));

function TeamTab({ me }: { me: Me }) {
  const q = useTeam();
  const may = useCan("admin");
  const send = useSend();
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState<{ id: string; name: string } | null>(null);
  return (
    <Load q={q}>
      {(t) => (
        <div className="grid gap-4">
          <Panel title="People" note={`${num(t.people.length + t.invites.length)} of ${t.seats} seats used`} action={may && <Button onClick={() => setInviting(true)}><UserPlus />Invite</Button>}>
            <ul>
              {t.people.map((p) => {
                const mine = p.user_id === me.user.id;
                const editable = may && !mine && can(me.role, p.role);
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0">
                    <PersonMark name={p.name} className="size-9" />
                    <span className="min-w-0 flex-1 basis-40"><span className="block truncate font-medium">{p.name}{mine && " (you)"}</span><span className="block truncate text-sm text-soft">{p.email}</span></span>
                    {editable ? <PickField label={`Role of ${p.name}`} className="w-32 [&_label]:sr-only" value={p.role} onChange={(role) => role !== p.role && send.mutate({ path: `/team/${p.id}`, method: "PATCH", body: { role } }, { onSuccess: () => toast.success(`${p.name} is now ${ROLES[role as Role].name.toLowerCase()}`) })} options={roleOptions(me.role)} /> : <Tag>{ROLES[p.role].name}</Tag>}
                    {editable && <Button variant="ghost" size="icon" aria-label={`Remove ${p.name}`} onClick={() => setLeaving(p)}><Trash2 /></Button>}
                  </li>
                );
              })}
            </ul>
          </Panel>
          {t.invites.length > 0 && (
            <Panel title="Open invites">
              <ul>{t.invites.map((i) => <li key={i.id} className="flex items-center gap-3 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.email}</span><span className="text-soft">{ROLES[i.role].name}, asked by {i.invited_by}, until {day(i.expires_at)}</span></span>{may && <Button variant="ghost" onClick={() => send.mutate({ path: `/invites/${i.id}`, method: "DELETE" }, { onSuccess: () => toast("Invite taken back") })}>Take back</Button>}</li>)}</ul>
            </Panel>
          )}
          <Panel title="What each role can do"><dl className="grid gap-3 text-sm">{(Object.keys(ROLES) as Role[]).map((r) => <div key={r} className="grid gap-x-4 sm:grid-cols-[6rem_1fr]"><dt className="font-medium">{ROLES[r].name}</dt><dd className="text-soft">{ROLES[r].about}</dd></div>)}</dl></Panel>
          {inviting && <Invite role={me.role} onClose={() => setInviting(false)} />}
          <Confirm open={!!leaving} onClose={() => setLeaving(null)} title={`Remove ${leaving?.name}?`} action="Remove" busy={send.isPending} onConfirm={() => send.mutate({ path: `/team/${leaving?.id}`, method: "DELETE" }, { onSuccess: () => { toast(`${leaving?.name} is out of the team`); setLeaving(null); } })}>They lose access right away. Everything they signed stays in the log.</Confirm>
        </div>
      )}
    </Load>
  );
}

function Invite({ role, onClose }: { role: Role; onClose: () => void }) {
  const send = useSend<{ path: string }>({ quiet: true });
  const f = useForm({ email: "", role: "approver" });
  if (send.data) {
    return (
      <FormDialog open last onClose={onClose} title="Invite ready" note={`Send this link to ${f.values.email} yourself, because email is not connected yet. It works once, for 7 days.`} submit="Done" busy={false} onSubmit={onClose}>
        <CopyField label="Invite link" value={`${window.location.origin}${send.data.path}`} />
      </FormDialog>
    );
  }
  return (
    <FormDialog open onClose={onClose} title="Invite someone" submit="Make invite" busy={send.isPending} error={otherError(send.error, ["email", "role"])} onSubmit={() => send.mutate({ path: "/team", body: f.values })}>
      <TextField label="Email" type="email" autoFocus error={errorOf(send.error, "email")} {...f.text("email")} />
      <PickField label="Role" value={f.values.role} onChange={(v) => f.set("role", v)} options={roleOptions(role)} hint={ROLES[f.values.role as Role]?.about} error={errorOf(send.error, "role")} />
    </FormDialog>
  );
}

const PLANS: { id: Store["plan"]; name: string; seats: string; about: string }[] = [
  { id: "starter", name: "Starter", seats: "3 seats", about: "For one person and a bit of help" },
  { id: "growth", name: "Growth", seats: "10 seats", about: "For a small team" },
  { id: "scale", name: "Scale", seats: "100 seats", about: "For a company" },
];

function PlanTab({ me }: { me: Me }) {
  const may = useCan("owner");
  const send = useSend();
  return (
    <Panel title="Plan" note="Every plan has all agents and channels. They differ in how many people can join. Payment is not connected, so changing is free.">
      <ul className="grid gap-3 sm:grid-cols-3">
        {PLANS.map((p) => {
          const here = me.store.plan === p.id;
          return (
            <li key={p.id} className={cn("grid content-between gap-4 rounded-lg p-4 ring-1 ring-line ring-inset", here && "bg-brand-soft ring-2 ring-brand")}>
              <div><h3 className="font-semibold">{p.name}</h3><p className="figure mt-1 text-xl font-medium">{p.seats}</p><p className="mt-1 text-sm text-soft">{p.about}</p></div>
              {here ? <p className="flex h-8 items-center text-sm font-medium text-good">Your plan</p> : may && <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate({ path: "/store", method: "PATCH", body: { plan: p.id } }, { onSuccess: () => toast.success(`You are on ${p.name}`) })}>Change to {p.name}</Button>}
            </li>
          );
        })}
      </ul>
      {!may && <p className="mt-4 text-sm text-soft">Only owners change the plan.</p>}
    </Panel>
  );
}

function ApiTab() {
  const may = useCan("admin");
  const q = useKeys(may);
  const send = useSend<{ key: string }>({ quiet: true });
  const del = useSend();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [gone, setGone] = useState<{ id: string; name: string } | null>(null);
  const close = () => { setOpen(false); setName(""); send.reset(); };
  if (!may) return <Empty title="Only admins see API keys" />;
  return (
    <div className="grid gap-4">
      <Panel title="API keys" note="A key lets another program read this store. It can't change anything." action={<Button onClick={() => setOpen(true)}><KeyRound />New key</Button>}>
        <Load q={q} rows={1}>
          {(keys) => keys.length ? <ul>{keys.map((k) => <li key={k.id} className="flex items-center gap-3 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0"><span className="min-w-0 flex-1"><span className="block font-medium">{k.name}</span><span className="text-soft"><code className="text-xs">{k.prefix}…</code> made {day(k.created_at)}, {k.last_used_at ? `used ${ago(k.last_used_at)}` : "never used"}</span></span><Button variant="ghost" onClick={() => setGone(k)}>Revoke</Button></li>)}</ul> : <p className="text-sm text-soft">No keys yet.</p>}
        </Load>
      </Panel>
      <Panel title="How to use one"><pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs"><code>{`curl -H "Authorization: Bearer YOUR_KEY" ${typeof window === "undefined" ? "" : window.location.origin}/api/orders`}</code></pre></Panel>
      <FormDialog open={open} last={!!send.data} onClose={close} title={send.data ? "Your new key" : "New API key"} note={send.data ? "Copy it now. It is not shown again." : undefined} submit={send.data ? "Done" : "Make key"} busy={send.isPending} error={otherError(send.error, ["name"])} onSubmit={() => (send.data ? close() : send.mutate({ path: "/keys", body: { name } }))}>
        {send.data ? <CopyField label="API key" value={send.data.key} /> : <TextField label="What is it for?" autoFocus placeholder="Weekly spreadsheet" value={name} onChange={(e) => setName(e.target.value)} error={errorOf(send.error, "name")} />}
      </FormDialog>
      <Confirm open={!!gone} onClose={() => setGone(null)} title={`Revoke ${gone?.name}?`} action="Revoke" busy={del.isPending} onConfirm={() => del.mutate({ path: `/keys/${gone?.id}`, method: "DELETE" }, { onSuccess: () => { setGone(null); toast("Key revoked"); } })}>Programs that use this key stop working right away.</Confirm>
    </div>
  );
}

function LogTab() {
  const [who, setWho] = useState("");
  const [changes, setChanges] = useState(true);
  const [page, setPage] = useState(0);
  const q = useLog({ who, changes: changes ? "true" : "", page });
  return (
    <Panel title="Work log" note="Everything people and agents did in this store.">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Choices label="Who" value={who} onChange={(v) => { setWho(v); setPage(0); }} options={[{ value: "", label: "Everyone" }, { value: "person", label: "People" }, { value: "agent", label: "Agents" }]} />
        <SwitchField label="Hide routine checks" checked={changes} onChange={(v) => { setChanges(v); setPage(0); }} />
      </div>
      <Load q={q}>{(l) => <div className={cn(q.isPlaceholderData && "opacity-60 transition-opacity")}><LogList lines={l.lines} /><Pager page={l.page} pages={l.pages} onChange={setPage} /></div>}</Load>
    </Panel>
  );
}
