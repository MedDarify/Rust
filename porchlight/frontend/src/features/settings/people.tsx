"use client";

import { GripVertical, Pencil, PhoneForwarded, UserPlus } from "lucide-react";
import { Reorder, useDragControls } from "motion/react";
import { useState } from "react";
import { Card, Load, Tag } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { Member, Role } from "@/gen/views";
import { act } from "@/lib/act";
import { useMe, useOwner } from "@/lib/hooks";
import { PLANS, ROLES } from "@/lib/names";
import { api } from "@/store/api";

export function PeopleSettings() {
  const q = api.useMembersQuery();
  return <Load q={q} rows={2} height="h-56">{(members) => <Members key={members.map((m) => m.id + m.active).join()} members={members} />}</Load>;
}

function Members({ members }: { members: Member[] }) {
  const me = useMe();
  const owner = useOwner();
  const active = members.filter((m) => m.active);
  const gone = members.filter((m) => !m.active);
  const [order, setOrder] = useState(active.map((m) => m.id));
  const [save] = api.useOrderMembersMutation();
  const [open, setOpen] = useState<Member | "new" | null>(null);
  if (!me) return null;
  const plan = PLANS[me.shop.plan];
  const put = (ids: string[]) => {
    setOrder(ids);
    void act(save(ids));
  };
  const step = (id: string, by: number) => {
    const at = order.indexOf(id);
    const to = at + by;
    if (to < 0 || to >= order.length) return;
    const next = order.filter((x) => x !== id);
    next.splice(to, 0, id);
    put(next);
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card title="Your people" note={`${active.length} of ${plan.members} in the ${plan.name} plan`} action={owner && <Button size="sm" onClick={() => setOpen("new")}><UserPlus />Add</Button>}>
        <ul className="grid">
          {[...active, ...gone].map((m) => (
            <li key={m.id} className="flex items-center gap-2.5 border-b py-2.5 first:pt-0 last:border-0 last:pb-0">
              <Face face={m.face} className={m.active ? "size-10" : "size-10 grayscale"} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.name}{m.id === me.user.id && <span className="font-normal text-soft">, you</span>}</span><span className="block truncate text-sm text-soft">{m.job || "No job yet"}, {m.email}</span></span>
              {m.active ? <Tag tone={m.role === "OWNER" ? "good" : "plain"}>{ROLES[m.role].name}</Tag> : <Tag>No access</Tag>}
              {owner && <Button variant="ghost" size="icon-sm" aria-label={`Change ${m.name}`} onClick={() => setOpen(m)}><Pencil /></Button>}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Who gets the call first?" note="When somebody wants a person, your team reaches out in this order." className="h-fit">
        <Reorder.Group axis="y" values={order} onReorder={setOrder} className="grid gap-2">
          {order.map((id, i) => {
            const m = active.find((x) => x.id === id);
            return m && <RingRow key={id} member={m} at={i + 1} free={!!owner} done={() => put(order)} step={(by) => step(id, by)} />;
          })}
        </Reorder.Group>
      </Card>
      {open && <MemberForm member={open === "new" ? undefined : open} close={() => setOpen(null)} />}
    </div>
  );
}
function RingRow({ member: m, at, free, done, step }: { member: Member; at: number; free: boolean; done: () => void; step: (by: number) => void }) {
  const drag = useDragControls();
  return (
    <Reorder.Item value={m.id} dragListener={false} dragControls={drag} onDragEnd={done} className="flex items-center gap-2.5 rounded-xl border bg-sheet p-2.5">
      <span className="figure grid size-6 place-items-center rounded-md bg-well text-xs font-semibold">{at}</span>
      <Face face={m.face} className="size-8" />
      <span className="min-w-0 flex-1 text-sm leading-tight"><span className="block truncate font-medium">{m.name}</span><span className="block truncate text-soft">{m.phone || "No phone number"}</span></span>
      {free ? <button type="button" aria-label={`Move ${m.name}. Use the arrow keys.`} onPointerDown={(e) => drag.start(e)} onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); step(by); } }} className="ring-focus cursor-grab! touch-none rounded-md p-1 text-soft active:cursor-grabbing!"><GripVertical className="size-4" /></button> : <PhoneForwarded aria-hidden className="size-4 text-soft" />}
    </Reorder.Item>
  );
}

const ROLE_OPTIONS = (Object.keys(ROLES) as Role[]).map((r) => ({ value: r, label: ROLES[r].name }));
function MemberForm({ member: m, close }: { member?: Member; close: () => void }) {
  const me = useMe();
  const { values, text, set } = useForm({ name: m?.name ?? "", email: m?.email ?? "", password: "", role: m?.role ?? ("STAFF" as Role), job: m?.job ?? "", phone: m?.phone ?? "", active: m?.active ?? true });
  const [add, one] = api.useAddMemberMutation();
  const [change, two] = api.useChangeMemberMutation();
  const error = one.error ?? two.error;
  const e = (f: string) => errorOf(error, f);
  return (
    <FormDialog
      open
      onClose={close}
      title={m ? m.name : "Add somebody"}
      note={m ? m.email : "Tell them the password yourself. They can change it later."}
      submit={m ? "Save" : "Add"}
      busy={one.isLoading || two.isLoading}
      error={otherError(error, ["name", "email", "password", "job", "phone", "role"])}
      onSubmit={async () => {
        const { name, email, password, role, job, phone, active } = values;
        const r = m ? await change({ id: m.id, name, role, job, phone, active }) : await add({ name, email, password, role, job, phone });
        if (!r.error) close();
      }}
    >
      <TextField label="Name" autoFocus error={e("name")} {...text("name")} />
      {!m && <><TextField label="Email" type="email" autoComplete="off" error={e("email")} {...text("email")} /><TextField label="First password" type="password" autoComplete="new-password" error={e("password")} {...text("password")} /></>}
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Job" placeholder="Crew lead" error={e("job")} {...text("job")} /><TextField label="Phone" type="tel" error={e("phone")} {...text("phone")} /></div>
      <PickField label="Role" hint={ROLES[values.role].about} value={values.role} onChange={(r) => set("role", r as Role)} options={ROLE_OPTIONS} error={e("role")} />
      {m && m.id !== me?.user.id && <SwitchField label="Can sign in" hint="Without access, the account and its history stay." checked={values.active} onChange={(v) => set("active", v)} />}
    </FormDialog>
  );
}
