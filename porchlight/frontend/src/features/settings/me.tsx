"use client";

import { LogOut, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Card, Tag } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { errorOf, otherError, TextField, useForm } from "@/components/shared/form";
import { useLeave, useNight } from "@/components/shell/user-menu";
import { Button } from "@/components/ui/button";
import type { Member } from "@/gen/views";
import { act } from "@/lib/act";
import { useMe } from "@/lib/hooks";
import { ROLES } from "@/lib/names";
import { api } from "@/store/api";

export function MySettings() {
  const me = useMe();
  if (!me) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Mine user={me.user} />
      <div className="grid content-start gap-4"><Password /><Look /></div>
    </div>
  );
}
function Mine({ user }: { user: Member }) {
  const { values, text } = useForm({ name: user.name, job: user.job, phone: user.phone });
  const [change, { isLoading, error }] = api.useChangeMeMutation();
  const leave = useLeave();
  return (
    <Card className="h-fit">
      <div className="flex items-center gap-4"><Face face={user.face} className="size-16" /><div className="min-w-0"><h2 className="truncate text-lg font-semibold">{user.name}</h2><p className="truncate text-sm text-soft">{user.email}</p></div><Tag tone="good" className="ml-auto">{ROLES[user.role].name}</Tag></div>
      <form className="grid gap-4" noValidate onSubmit={(e) => (e.preventDefault(), void act(change(values), "Saved"))}>
        <TextField label="Name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
        <TextField label="Job" error={errorOf(error, "job")} {...text("job")} />
        <TextField label="Phone" type="tel" autoComplete="tel" hint="Your team texts you here when somebody needs you." error={errorOf(error, "phone")} {...text("phone")} />
        <div className="flex flex-wrap gap-2"><Button type="submit" size="lg" disabled={isLoading}>Save</Button><Button type="button" size="lg" variant="outline" onClick={() => void leave()}><LogOut />Sign out</Button></div>
      </form>
    </Card>
  );
}
function Password() {
  const [n, setN] = useState(0);
  return <Card title="Password" note="Signs you out on all other devices."><PasswordForm key={n} done={() => setN(n + 1)} /></Card>;
}
function PasswordForm({ done }: { done: () => void }) {
  const { values, text } = useForm({ current: "", next: "" });
  const [change, { isLoading, error }] = api.usePasswordMutation();
  return (
    <form className="grid gap-4" noValidate onSubmit={async (e) => { e.preventDefault(); if (await act(change(values), "Your password is changed")) done(); }}>
      <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(error, "current")} {...text("current")} />
      <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." error={errorOf(error, "next") ?? otherError(error, ["current", "next"])} {...text("next")} />
      <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={isLoading || !values.current || !values.next}>Change it</Button>
    </form>
  );
}
function Look() {
  const { dark, turn } = useNight();
  return (
    <Card title="Colors">
      <div role="radiogroup" aria-label="Colors" className="grid grid-cols-2 gap-2">{[{ name: "Light", icon: Sun, on: !dark }, { name: "Dark", icon: Moon, on: dark }].map((o) => <button key={o.name} type="button" role="radio" aria-checked={o.on} onClick={() => !o.on && turn()} className={cn("ring-focus flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium", o.on ? "border-moss bg-moss-soft" : "hover:bg-panel")}><o.icon className="size-4" />{o.name}</button>)}</div>
    </Card>
  );
}
