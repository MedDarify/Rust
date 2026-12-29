"use client";

import { Check, Copy, Eye, Minus, Plus, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Choices, Empty, Filter, Load, PageHead, Pager, Panel, Person, SearchField, Tag } from "@/components/shared/bits";
import { errorOf, FormDialog, otherError, PickField, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { LogList } from "@/components/shared/log-list";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useCalm, useCan } from "@/lib/hooks";
import { AREAS, ROLES } from "@/lib/names";
import { ago } from "@/lib/time";
import type { Area, Role } from "@/lib/types";
import { api } from "@/store/api";

const TABS = [
  { value: "account", label: "Your account", area: null },
  { value: "network", label: "Network", area: "admin" },
  { value: "people", label: "Sign-ins", area: "admin" },
  { value: "roles", label: "Roles", area: null },
  { value: "log", label: "Activity", area: "admin" },
] as const;

export function SettingsPage({ tab }: { tab: string }) {
  const router = useRouter();
  const can = useCan();
  const tabs = TABS.filter((t) => !t.area || can(t.area));
  const here = tabs.find((t) => t.value === tab)?.value ?? "account";
  const edit = can("admin", "edit");
  return (
    <>
      <PageHead title="Settings"><Choices label="Part of the settings" value={here} onChange={(v) => router.push(`/app/settings/${v}`)} options={tabs.map(({ value, label }) => ({ value, label }))} /></PageHead>
      {here === "account" && <Account />}
      {here === "network" && <Network edit={edit} />}
      {here === "people" && <SignIns edit={edit} />}
      {here === "roles" && <RoleTable />}
      {here === "log" && <Log />}
    </>
  );
}

function Account() {
  const { data: me } = api.useMeQuery();
  const [rename, naming] = api.useRenameMutation();
  const [password, changing] = api.usePasswordMutation();
  const name = useForm({ name: me?.user.name ?? "" });
  const pass = useForm({ current: "", next: "" });
  if (!me) return null;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <Panel title="You" note={`${ROLES[me.user.role].name}. ${ROLES[me.user.role].about}.`}>
        <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await rename(name.values.name))) toast.success("Saved"); }}>
          <TextField label="Name" autoComplete="name" error={errorOf(naming.error, "name")} {...name.text("name")} />
          <TextField label="Email" value={me.user.email} readOnly hint="Only an admin can give you another address." className="opacity-80" />
          <SubmitButton busy={naming.isLoading} className="justify-self-start">Save</SubmitButton>
        </form>
      </Panel>
      <Panel title="Password" note="Changing it signs you out everywhere else.">
        <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await password(pass.values))) { toast.success("Password changed"); pass.set("current", ""); pass.set("next", ""); } }}>
          <TextField label="Current password" type="password" autoComplete="current-password" error={errorOf(changing.error, "current")} {...pass.text("current")} />
          <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(changing.error, "next") ?? otherError(changing.error, ["current", "next"])} {...pass.text("next")} />
          <SubmitButton busy={changing.isLoading} className="justify-self-start">Change password</SubmitButton>
        </form>
      </Panel>
    </div>
  );
}

function Network({ edit }: { edit: boolean }) {
  const { data: me } = api.useMeQuery();
  const lists = api.useListsQuery();
  const [update, { isLoading, error }] = api.useUpdateNetworkMutation();
  const { values, text, set } = useForm({ name: me?.network.name ?? "", timezone: me?.network.timezone ?? "UTC" });
  const [open, setOpen] = useState<"location" | "department" | "ward" | null>(null);
  const zones = [...new Set([values.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])];
  const add = (what: typeof open) => edit && <Button variant="outline" onClick={() => setOpen(what)}><Plus />Add</Button>;
  return (
    <Load q={lists}>
      {(l) => (
        <div className="gap-4 lg:columns-2 lg:gap-5 [&>section]:mb-4 [&>section]:break-inside-avoid lg:[&>section]:mb-5">
          <Panel title="The network">
            <form noValidate className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if ("data" in (await update(values))) toast.success("Saved"); }}>
              <TextField label="Name" readOnly={!edit} error={errorOf(error, "name")} {...text("name")} />
              {edit ? <PickField label="Time zone" hint="Every time in the app is shown on this clock." value={values.timezone} onChange={(v) => set("timezone", v)} options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} error={errorOf(error, "timezone")} /> : <TextField label="Time zone" readOnly value={values.timezone} />}
              {edit && <SubmitButton busy={isLoading} className="justify-self-start">Save</SubmitButton>}
            </form>
          </Panel>
          <Panel title="Locations" action={add("location")}><ul>{l.locations.map((x) => <li key={x.id} className="flex justify-between gap-3 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0"><span className="font-medium">{x.name}</span><span className="text-soft">{x.kind === "HOSPITAL" ? "Hospital" : "Clinic"}</span></li>)}</ul></Panel>
          <Panel title="Departments" action={add("department")}>{l.departments.length ? <ul className="flex flex-wrap gap-2">{l.departments.map((d) => <li key={d.id}><Tag className="h-8 px-3.5 text-sm text-ink">{d.name}</Tag></li>)}</ul> : <Empty title="No departments yet">Doctors and wards belong to one.</Empty>}</Panel>
          <Panel title="Wards" action={l.departments.length > 0 && add("ward")}>{l.units.length ? <ul>{l.units.map((u) => <li key={u.id} className="flex justify-between gap-3 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0"><span><span className="font-medium">{u.name}</span><span className="block text-xs text-soft">{l.departments.find((d) => d.id === u.departmentId)?.name}</span></span><span className="text-right text-soft">{plural(u.beds, "bed")}<span className="block text-xs">1 nurse for {u.nurseRatio}</span></span></li>)}</ul> : <Empty title="No wards yet">{l.departments.length ? "Add one to get beds and shifts." : "Add a department first, then its wards."}</Empty>}</Panel>
          {open === "location" && <LocationDialog onClose={() => setOpen(null)} />}
          {open === "department" && <DepartmentDialog onClose={() => setOpen(null)} />}
          {open === "ward" && <WardDialog onClose={() => setOpen(null)} />}
        </div>
      )}
    </Load>
  );
}

function LocationDialog({ onClose }: { onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddLocationMutation();
  const { values, text, set } = useForm({ name: "", kind: "CLINIC" });
  return (
    <FormDialog open onClose={onClose} title="Add a location" submit="Add" busy={isLoading} error={otherError(error, ["name", "kind"])} onSubmit={async () => { if ("data" in (await add(values))) { toast.success(`Added ${values.name}`); onClose(); } }}>
      <TextField label="Name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <PickField label="Kind" value={values.kind} onChange={(v) => set("kind", v)} options={[{ value: "HOSPITAL", label: "Hospital" }, { value: "CLINIC", label: "Clinic" }]} error={errorOf(error, "kind")} />
    </FormDialog>
  );
}
function DepartmentDialog({ onClose }: { onClose: () => void }) {
  const [add, { isLoading, error }] = api.useAddDepartmentMutation();
  const { values, text } = useForm({ name: "" });
  return <FormDialog open onClose={onClose} title="Add a department" submit="Add" busy={isLoading} error={otherError(error, ["name"])} onSubmit={async () => { if ("data" in (await add(values))) { toast.success(`Added ${values.name}`); onClose(); } }}><TextField label="Name" autoFocus error={errorOf(error, "name")} {...text("name")} /></FormDialog>;
}
function WardDialog({ onClose }: { onClose: () => void }) {
  const { data: l } = api.useListsQuery();
  const [add, { isLoading, error }] = api.useAddUnitMutation();
  const { values, text, set } = useForm({ name: "", code: "", locationId: l?.locations[0]?.id ?? "", departmentId: "", beds: "12", nurseRatio: "6" });
  const err = (f: string) => errorOf(error, f);
  return (
    <FormDialog open wide onClose={onClose} title="Add a ward" submit="Add" busy={isLoading} error={otherError(error, Object.keys(values))} onSubmit={async () => { if ("data" in (await add(values))) { toast.success(`Added ${values.name}`); onClose(); } }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" autoFocus error={err("name")} {...text("name")} />
        <TextField label="Short code" hint="It starts every bed name, like 4W-01." error={err("code")} {...text("code")} />
        <PickField label="Location" value={values.locationId} onChange={(v) => set("locationId", v)} options={(l?.locations ?? []).map((x) => ({ value: x.id, label: x.name }))} error={err("locationId")} />
        <PickField label="Department" value={values.departmentId} onChange={(v) => set("departmentId", v)} options={(l?.departments ?? []).map((x) => ({ value: x.id, label: x.name }))} error={err("departmentId")} />
        <TextField label="Beds" inputMode="numeric" error={err("beds")} {...text("beds")} />
        <TextField label="Patients for one nurse" inputMode="numeric" error={err("nurseRatio")} {...text("nurseRatio")} />
      </div>
    </FormDialog>
  );
}

const roleOptions = (Object.keys(ROLES) as Role[]).map((r) => ({ value: r, label: ROLES[r].name }));

function SignIns({ edit }: { edit: boolean }) {
  const q = api.useUsersQuery();
  const { data: me } = api.useMeQuery();
  const [update] = api.useUpdateUserMutation();
  const [cancel] = api.useCancelInviteMutation();
  const [inviting, setInviting] = useState(false);
  return (
    <Load q={q}>
      {(d) => (
        <div className="grid gap-4 lg:gap-5">
          <Panel title="People who can sign in" action={edit && <Button onClick={() => setInviting(true)}><UserPlus />Invite</Button>}>
            <ul>{d.people.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0">
                <Person name={p.name} sub={p.email} className={p.active ? undefined : "opacity-50"} />
                <div className="flex items-center gap-3">
                  <span className="text-xs text-soft max-sm:hidden">{p.active ? (p.lastSeen ? `Seen ${ago(p.lastSeen)}` : "Not signed in yet") : "Switched off"}</span>
                  {edit ? <PickRole value={p.role} name={p.name} onChange={(role) => act(update({ id: p.id, role }), `${p.name} is now ${ROLES[role].name.toLowerCase()}`)} /> : <Tag>{ROLES[p.role].name}</Tag>}
                  {edit && p.id !== me?.user.id && <Button variant="ghost" onClick={() => act(update({ id: p.id, active: !p.active }), p.active ? `${p.name} can’t sign in any more` : `${p.name} can sign in again`)}>{p.active ? "Switch off" : "Switch on"}</Button>}
                </div>
              </li>
            ))}</ul>
          </Panel>
          {d.invites.length > 0 && <Panel title="Open invitations"><ul>{d.invites.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 border-b py-3 text-sm first:pt-0 last:border-0 last:pb-0"><span className="min-w-0"><span className="block truncate font-medium">{i.email}</span><span className="text-xs text-soft">{ROLES[i.role].name}, ends {ago(i.expiresAt)}</span></span>{edit && <Button variant="ghost" onClick={() => act(cancel(i.id), "Invitation cancelled")}><X />Cancel</Button>}</li>)}</ul></Panel>}
          {inviting && <InviteDialog onClose={() => setInviting(false)} />}
        </div>
      )}
    </Load>
  );
}

function PickRole({ value, name, onChange }: { value: Role; name: string; onChange: (r: Role) => void }) {
  return <Filter label={`Role of ${name}`} value={value} onChange={(r) => onChange(r as Role)} options={roleOptions} />;
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const [send, { isLoading, error, data }] = api.useSendInviteMutation();
  const { values, text, set } = useForm({ email: "", role: "NURSE" as Role });
  const link = data && `${window.location.origin}${data.link}`;
  if (link) return (
    <FormDialog open last onClose={onClose} title="Send this link yourself" note={`Wardline does not send email. The link works once, for ${values.email}, and it is shown only now.`} submit="Done" busy={false} onSubmit={onClose}>
      <div className="flex gap-2"><TextField label="Link" readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1" /><Button type="button" size="lg" variant="outline" className="self-end" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Copied"), () => toast.error("Select the link and copy it by hand."))}><Copy />Copy</Button></div>
    </FormDialog>
  );
  return (
    <FormDialog open onClose={onClose} title="Invite a colleague" submit="Make a link" busy={isLoading} error={otherError(error, ["email", "role"])} onSubmit={() => void send(values)}>
      <TextField label="Email" type="email" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <PickField label="Role" value={values.role} onChange={(v) => set("role", v as Role)} options={roleOptions} hint={ROLES[values.role].about} error={errorOf(error, "role")} />
    </FormDialog>
  );
}

const MARK = { edit: [Check, "bg-brand text-white dark:text-[#06281a]", "Can change"], view: [Eye, "bg-brand-soft text-good", "Can read"], none: [Minus, "text-quiet", "No access"] } as const;
function RoleTable() {
  const q = api.useRolesQuery();
  const { data: me } = api.useMeQuery();
  return (
    <Load q={q}>
      {(r) => (
        <Panel title="What each role can do" note="The server checks this table for every request.">
          <div className="overflow-x-auto pt-1.5" tabIndex={0} role="region" aria-label="Roles and rights">
            <table className="w-full min-w-[48rem] text-sm">
              <thead><tr className="border-b"><th scope="col" className="pb-3 text-left text-xs font-medium text-soft">Area</th>{r.roles.map((x) => <th key={x} scope="col" className="px-1 pb-3 text-center text-xs font-medium"><span className={x === me?.user.role ? "rounded-full bg-bar px-2.5 py-1 text-white" : "text-soft"}>{ROLES[x].name}</span></th>)}</tr></thead>
              <tbody>{r.areas.map((a: Area) => <tr key={a} className="border-b last:border-0"><th scope="row" className="py-2.5 text-left font-medium">{AREAS[a]}</th>{r.roles.map((x) => { const [Icon, look, name] = MARK[r.matrix[x][a]]; return <td key={x} className="py-2.5"><span title={name} className={`mx-auto grid size-7 place-items-center rounded-full ${look}`}><Icon className="size-3.5" aria-hidden /><span className="sr-only">{name}</span></span></td>; })}</tr>)}</tbody>
            </table>
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-soft">{Object.values(MARK).map(([Icon, look, name]) => <li key={name} className="flex items-center gap-2"><span aria-hidden className={`grid size-5 place-items-center rounded-full ${look}`}><Icon className="size-3" /></span>{name}</li>)}</ul>
        </Panel>
      )}
    </Load>
  );
}

function Log() {
  const [word, setWord] = useState("");
  const calm = useCalm(word.trim());
  const [area, setArea] = useState("");
  const [agents, setAgents] = useState(false);
  const filter = `${calm}|${area}|${agents}`;
  const [at, setAt] = useState({ filter, page: 0 });
  const page = at.filter === filter ? at.page : 0;
  const q = api.useLogQuery({ q: calm, area, agents, page });
  return (
    <Panel title="Activity" note="Who changed or opened what. Nobody can edit this list.">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchField label="Person, action or detail" value={word} onChange={setWord} className="w-full sm:w-72" />
        <Filter label="Area" value={area} onChange={setArea} all="All areas" options={Object.entries(AREAS).map(([value, label]) => ({ value, label }))} />
        <div className="sm:ml-auto"><SwitchField label="Only from agents" checked={agents} onChange={setAgents} /></div>
      </div>
      <Load q={q}>{(d) => <><LogList lines={d.lines} empty="Nothing matches." /><Pager page={d.page} pages={d.pages} onChange={(n) => setAt({ filter, page: n })} /></>}</Load>
    </Panel>
  );
}
