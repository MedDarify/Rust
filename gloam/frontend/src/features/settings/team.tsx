"use client";

import { Copy, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, Failed, Filter, Load, Pager, Panel, PersonMark, Row, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Role } from "@/gen/views";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useAdmin, useCalm, useMe } from "@/lib/hooks";
import { PLANS, ROLES } from "@/lib/names";
import { clock, date, shortDate } from "@/lib/time";
import { api } from "@/store/api";

const ROLE_OPTIONS = Object.entries(ROLES).map(([value, r]) => ({ value, label: r.name }));

function Invite({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [send, { isLoading, error, data, reset }] = api.useSendInviteMutation();
  const [v, setV] = useState<{ email: string; role: Role }>({ email: "", role: "MEMBER" });
  const link = data ? `${window.location.origin}/join/${data.token}` : "";
  const close = () => {
    onClose();
    setV({ email: "", role: "MEMBER" });
    reset();
  };
  return (
    <FormDialog open={open} onClose={close} title={data ? "Send this link" : "Invite someone"} note={data ? `It works once, for ${v.email}, and for seven days. You see it only now.` : undefined} submit={data ? "Done" : "Make a link"} last={!!data} busy={isLoading} error={otherError(error, ["email", "role"])} onSubmit={() => (data ? close() : void send(v))}>
      {data ? <div className="flex gap-2"><Input readOnly aria-label="Link to join" value={link} onFocus={(e) => e.target.select()} className="h-10" /><Button type="button" size="icon-lg" className="size-10" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.error("The browser did not allow copying."))}><Copy /><span className="sr-only">Copy the link</span></Button></div> : (
        <>
          <TextField label="Email" type="email" autoFocus value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} error={errorOf(error, "email")} />
          <PickField label="Role" value={v.role} onChange={(role) => setV({ ...v, role: role as Role })} options={ROLE_OPTIONS} hint={ROLES[v.role].about} />
        </>
      )}
    </FormDialog>
  );
}

export function PeopleSettings() {
  const q = api.usePeopleQuery();
  const me = useMe();
  const admin = useAdmin();
  const [change] = api.useChangePersonMutation();
  const [drop] = api.useDropInviteMutation();
  const [open, setOpen] = useState(false);
  return (
    <Load q={q}>
      {({ people, invites }) => (
        <>
          <Panel title={plural(people.length, "person", "people")} action={admin && <Button size="sm" onClick={() => setOpen(true)}><UserPlus />Invite</Button>}>
            <ul>
              {people.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 border-b py-3 last:border-0">
                  <PersonMark name={p.name} className={p.active ? "" : "opacity-40"} />
                  <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{p.name}{p.id === me?.user.id && <span className="font-normal text-soft"> (you)</span>}</span><span className="block truncate text-xs text-soft">{p.email}, since {date(p.createdAt)}</span></span>
                  {!p.active && <Tag>Can’t sign in</Tag>}
                  {admin && p.id !== me?.user.id ? (
                    <><Filter label={`Role of ${p.name}`} value={p.role} onChange={(role) => act(change({ id: p.id, role: role as Role }), "Role changed")} options={ROLE_OPTIONS} /><Button variant="ghost" size="sm" onClick={() => act(change({ id: p.id, active: !p.active }), p.active ? `${p.name} can no longer sign in` : `${p.name} can sign in again`)}>{p.active ? "Block" : "Allow"}</Button></>
                  ) : <Tag tone={p.role === "ADMIN" ? "brand" : "plain"}>{ROLES[p.role].name}</Tag>}
                </li>
              ))}
            </ul>
          </Panel>
          {invites.length > 0 && (
            <Panel title="Invited" note="They have not joined yet.">
              <ul>{invites.map((i) => <li key={i.id} className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.email}</span><span className="block text-xs text-soft">{ROLES[i.role].name}, invited by {i.invitedBy}, open until {shortDate(i.expiresAt)}</span></span>{admin && <Button variant="ghost" size="sm" onClick={() => act(drop(i.id), "Invitation taken back")}>Take back</Button>}</li>)}</ul>
            </Panel>
          )}
          <Invite open={open} onClose={() => setOpen(false)} />
        </>
      )}
    </Load>
  );
}

export function WorkspaceSettings() {
  const me = useMe();
  const admin = useAdmin();
  const [change, { isLoading, error }] = api.useChangeWorkspaceMutation();
  const [v, setV] = useState({ name: me?.workspace.name ?? "", timezone: me?.workspace.timezone ?? "UTC" });
  if (!me) return null;
  const zones = [...new Set([me.workspace.timezone, ...Intl.supportedValuesOf("timeZone")])].sort().map((z) => ({ value: z, label: z.replaceAll("_", " ") }));
  if (!admin) return <Panel title="Workspace"><dl><Row label="Name">{me.workspace.name}</Row><Row label="Time zone">{me.workspace.timezone}</Row><Row label="Plan">{PLANS[me.workspace.plan]}</Row></dl></Panel>;
  return (
    <>
      <Panel title="Workspace">
        <form noValidate onSubmit={(e) => (e.preventDefault(), void act(change(v), "Saved"))} className="grid gap-4">
          <TextField label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errorOf(error, "name")} />
          <PickField label="Time zone" value={v.timezone} onChange={(timezone) => setV({ ...v, timezone })} options={zones} hint="Agents start on this clock, and the sky follows it." error={errorOf(error, "timezone")} />
          <SubmitButton busy={isLoading} size="default" className="w-fit">Save</SubmitButton>
        </form>
      </Panel>
      <Panel title="Plan"><p className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>You are on <strong className="font-medium">{PLANS[me.workspace.plan]}</strong>.</span><Button variant="outline" nativeButton={false} render={<Link href="/app/usage#plans" />}>See the plans</Button></p></Panel>
    </>
  );
}

export function Log() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const calm = useCalm(q.trim());
  const log = api.useAuditQuery({ q: calm, page });
  if (log.error) return <Failed error={log.error} />;
  return (
    <Panel title="What happened here" note="Sign-ins, invitations, agents, and everything that was sent or deleted.">
      <SearchField label="Find in the log" value={q} onChange={(v) => (setQ(v), setPage(1))} className="mb-3" />
      <Load q={log}>
        {(d) => d.entries.length ? (
          <>
            <ol>{d.entries.map((e) => <li key={e.id} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 border-b py-2.5 text-sm last:border-0"><time className="figure text-xs leading-5 text-soft">{shortDate(e.at)}, {clock(e.at)}</time><span><span className="font-medium">{e.actor}</span><span className="text-soft">: {e.action}</span>{e.detail && <span className="block text-xs text-soft">{e.detail}</span>}</span></li>)}</ol>
            <Pager page={d.page} pages={d.pages} onChange={setPage} />
          </>
        ) : <Empty title="Nothing in the log fits" />}
      </Load>
    </Panel>
  );
}
