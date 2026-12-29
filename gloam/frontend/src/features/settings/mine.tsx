"use client";

import { Check, KeyRound, Laptop, Loader2, Monitor, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { cn } from "cn";
import { Choices, Empty, Load, Panel, Tag } from "@/components/shared/bits";
import { Confirm } from "@/components/shared/confirm";
import { AreaField, errorOf, otherError, SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import type { Accent, Length, Me, Prefs, SkyChoice, Tone } from "@/gen/views";
import { act } from "@/lib/act";
import { useMe } from "@/lib/hooks";
import { skyAt, skyCss, hourOfSky } from "@/lib/sky";
import { ago, date, hourOf } from "@/lib/time";
import { api } from "@/store/api";
import { useModels } from "../chat/composer";

const withMe = (Body: React.ComponentType<{ me: Me }>) =>
  function Loaded() {
    const me = useMe();
    return me ? <Body me={me} /> : null;
  };

export const You = withMe(function You({ me }) {
  const [change, changing] = api.useChangeMeMutation();
  const [password, setting] = api.usePasswordMutation();
  const [signOut] = api.useSignOutDeviceMutation();
  const devices = api.useDevicesQuery();
  const [name, setName] = useState(me.user.name);
  const { values, text, set } = useForm({ current: "", next: "" });
  return (
    <>
      <Panel title="Your name">
        <form onSubmit={(e) => (e.preventDefault(), void act(change({ name }), "Saved"))} className="flex flex-wrap items-end gap-3"><TextField label="Name" className="min-w-56 flex-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" error={errorOf(changing.error, "name")} /><SubmitButton busy={changing.isLoading} size="default" className="h-10" disabled={name === me.user.name || changing.isLoading}>Save</SubmitButton></form>
        <p className="mt-3 text-[0.8125rem] text-soft">You sign in with {me.user.email}. Here since {date(me.user.createdAt)}.</p>
      </Panel>
      <Panel title="Password" note="Changing it signs you out on every other device.">
        <form noValidate onSubmit={async (e) => {
          e.preventDefault();
          if (await act(password(values), "Password changed")) {
            set("current", "");
            set("next", "");
          }
        }} className="grid gap-4 sm:grid-cols-2">
          <TextField label="Password now" type="password" autoComplete="current-password" error={errorOf(setting.error, "current")} {...text("current")} />
          <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(setting.error, "next")} {...text("next")} />
          <SubmitButton busy={setting.isLoading} size="default" className="w-fit"><KeyRound />Change the password</SubmitButton>
        </form>
      </Panel>
      <Panel title="Where you are signed in">
        <Load q={devices} rows={1}>
          {(list) => (
            <ul>
              {list.map((d) => <li key={d.id} className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0"><Laptop className="size-4 shrink-0 text-soft" aria-hidden /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.device}</span><span className="block text-xs text-soft">Last used {ago(d.lastUsed)}</span></span>{d.current ? <Tag tone="good">This one</Tag> : <Button variant="ghost" size="sm" onClick={() => act(signOut(d.id), "Signed out there")}>Sign out</Button>}</li>)}
            </ul>
          )}
        </Load>
      </Panel>
    </>
  );
});

const SKIES: { value: SkyChoice; name: string }[] = [{ value: "CLOCK", name: "Like the clock" }, { value: "DAWN", name: "Morning" }, { value: "DAY", name: "Midday" }, { value: "DUSK", name: "Evening" }, { value: "NIGHT", name: "Night" }];
const ACCENTS: { value: Accent; name: string; light: string; dark: string }[] = [{ value: "INK", name: "Ink", light: "#17181f", dark: "#f4f4f8" }, { value: "FERN", name: "Fern", light: "#17704a", dark: "#6fd6a4" }, { value: "IRIS", name: "Iris", light: "#5146d9", dark: "#aaa3ff" }, { value: "EMBER", name: "Ember", light: "#b8451a", dark: "#ff9d73" }];

export const Look = withMe(function Look({ me }) {
  const [change] = api.useChangeMeMutation();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const set = (p: Partial<Prefs>) => act(change(p));
  return (
    <>
      <Panel title="The sky" note="It follows the clock of the workspace, or stays at the hour you like most.">
        <div role="radiogroup" aria-label="The sky" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {SKIES.map((s) => {
            const on = me.prefs.sky === s.value;
            return <button key={s.value} type="button" role="radio" aria-checked={on} onClick={() => set({ sky: s.value })} className="ring-focus group rounded-2xl text-left"><span style={{ background: skyCss(skyAt(hourOfSky(s.value, hourOf(new Date())), dark)) }} className={cn("grid h-24 place-items-center rounded-2xl border outline-2 outline-offset-2 transition-transform group-hover:scale-[1.03]", on ? "outline-brand" : "outline-transparent")}>{on && <motion.span layoutId="sky-on" className="grid size-7 place-items-center rounded-full bg-brand text-brand-on"><Check className="size-4" /></motion.span>}</span><span className="mt-2 block px-1 text-[0.8125rem]">{s.name}</span></button>;
          })}
        </div>
      </Panel>
      <Panel title="Light or dark" note="Saved on this device."><Choices label="Light or dark" value={(theme ?? "light") as "light" | "dark" | "system"} onChange={setTheme} options={[{ value: "light", label: <><Sun className="size-3.5" />Light</> }, { value: "dark", label: <><Moon className="size-3.5" />Dark</> }, { value: "system", label: <><Monitor className="size-3.5" />Like this device</> }]} /></Panel>
      <Panel title="Colour of buttons">
        <div role="radiogroup" aria-label="Colour of buttons" className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => <button key={a.value} type="button" role="radio" aria-checked={me.prefs.accent === a.value} onClick={() => set({ accent: a.value })} className={cn("ring-focus flex h-11 items-center gap-2.5 rounded-full border pr-4 pl-2 text-sm transition-colors", me.prefs.accent === a.value ? "border-brand bg-tint font-medium" : "hover:bg-well")}><span className="size-7 rounded-full" style={{ background: dark ? a.dark : a.light }} />{a.name}</button>)}
        </div>
      </Panel>
    </>
  );
});

const TONES: { value: Tone; label: string }[] = [{ value: "BALANCED", label: "Neutral" }, { value: "WARM", label: "Warm" }, { value: "DIRECT", label: "Direct" }];
const LENGTHS: { value: Length; label: string }[] = [{ value: "SHORT", label: "Short" }, { value: "MEDIUM", label: "Medium" }, { value: "LONG", label: "Long" }];
type Draft = Pick<Prefs, "tone" | "length" | "instructions" | "showSteps" | "model">;

export const Answers = withMe(function Answers({ me }) {
  const saved: Draft = { tone: me.prefs.tone, length: me.prefs.length, instructions: me.prefs.instructions, showSteps: me.prefs.showSteps, model: me.prefs.model };
  const [v, setV] = useState(saved);
  const [change, { isLoading, error }] = api.useChangeMeMutation();
  const { models, key } = useModels();
  const open = JSON.stringify(v) !== JSON.stringify(saved);
  return (
    <>
      <Panel title="How answers sound">
        <div className="grid gap-5">
          <div className="grid gap-2"><span className="text-sm font-medium">Tone</span><Choices label="Tone" value={v.tone} onChange={(tone) => setV({ ...v, tone })} options={TONES} /></div>
          <div className="grid gap-2"><span className="text-sm font-medium">Length</span><Choices label="Length" value={v.length} onChange={(length) => setV({ ...v, length })} options={LENGTHS} /></div>
          <AreaField label="What to keep in mind" value={v.instructions} onChange={(e) => setV({ ...v, instructions: e.target.value })} maxLength={2000} placeholder="I run a small lamp studio. Give prices in dollars." error={errorOf(error, "instructions")} hint="Goes with every question you ask. The Claude models follow it, the built-in engine only follows the length." />
          <SwitchField label="Show the steps" hint="What was read and calculated on the way to an answer." checked={v.showSteps} onChange={(showSteps) => setV({ ...v, showSteps })} />
        </div>
      </Panel>
      <Panel title="Who answers" note={key ? "You can pick another one for each question." : "The Claude models work once the server has an API key in its .env file."}>
        <div role="radiogroup" aria-label="Who answers" className="grid gap-2">
          {[{ id: "", name: "The best that works", about: "Claude when there is a key, the built-in engine when not", price: "", ready: true }, ...models].map((m) => <button key={m.id} type="button" role="radio" aria-checked={v.model === m.id} disabled={!m.ready} onClick={() => setV({ ...v, model: m.id })} className={cn("ring-focus flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors disabled:opacity-55", v.model === m.id ? "border-brand bg-tint" : "enabled:hover:bg-well")}><span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", v.model === m.id && "border-transparent bg-brand text-brand-on")}>{v.model === m.id && <Check className="size-3" />}</span><span className="min-w-0 flex-1 text-sm"><span className="block font-medium">{m.name}</span><span className="block text-[0.8125rem] text-soft">{m.about}</span></span><span className="hidden max-w-44 text-right text-xs text-soft sm:block">{m.price}</span></button>)}
        </div>
      </Panel>
      {!!otherError(error, ["instructions"]) && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">{otherError(error, ["instructions"])}</p>}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="sticky bottom-24 z-10 flex items-center gap-2 rounded-full bg-[#17181f] p-1.5 pl-5 text-sm text-white shadow-2xl lg:bottom-6 dark:bg-[#33343f]">
            <span className="flex-1">Not saved yet</span>
            <Button variant="ghost" size="sm" className="text-white hover:bg-white/15 hover:text-white" onClick={() => setV(saved)}>Undo</Button>
            <Button size="sm" className="bg-white text-[#17181f] hover:bg-white/85" disabled={isLoading} onClick={() => act(change(v), "Saved")}>{isLoading && <Loader2 className="animate-spin" />}Save</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export const MemorySettings = withMe(function MemorySettings({ me }) {
  const q = api.useMemoriesQuery();
  const [change] = api.useChangeMeMutation();
  const [add, { isLoading: adding }] = api.useAddMemoryMutation();
  const [drop, { isLoading: dropping }] = api.useDropMemoryMutation();
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Panel><SwitchField label="Use memory in answers" hint="Facts you saved go with your questions. Only you can see them." checked={me.prefs.useMemory} onChange={(useMemory) => act(change({ useMemory }))} /></Panel>
      <Panel title="What Gloam remembers" note="Say “Remember that …” in a chat, or write it here." action={!!q.data?.length && <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>Forget everything</Button>}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (text.trim() && (await act(add(text.trim()), "Remembered"))) setText("");
        }} className="mb-4 flex items-center gap-2 rounded-full border bg-sheet/60 p-1"><input aria-label="A fact to remember" placeholder="Our financial year starts in January" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} className="h-8 min-w-0 flex-1 bg-transparent px-3.5 text-sm outline-none placeholder:text-soft" /><Button size="sm" type="submit" disabled={adding || !text.trim()}><Plus />Remember</Button></form>
        <Load q={q} rows={1}>
          {(list) => list.length ? <ul><AnimatePresence initial={false}>{list.map((m) => <motion.li key={m.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0"><span className="min-w-0 flex-1">{m.text}<span className="block text-xs text-soft">{ago(m.at)}</span></span><Button variant="ghost" size="icon-sm" onClick={() => act(drop(m.id), "Forgotten")}><Trash2 /><span className="sr-only">Forget “{m.text}”</span></Button></motion.li>)}</AnimatePresence></ul> : <Empty title="Nothing remembered yet" />}
        </Load>
      </Panel>
      <Confirm open={asking} onClose={() => setAsking(false)} title="Forget everything?" action="Forget everything" busy={dropping} onConfirm={async () => {
        if (await act(drop(undefined), "All forgotten")) setAsking(false);
      }}>All {q.data?.length} facts are deleted. Your chats stay.</Confirm>
    </>
  );
});
