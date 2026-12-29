"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import { Logo } from "@/components/art/logo";
import { AgentMark } from "@/components/shared/bits";
import { SubmitButton, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { plural, toCents, usdRound } from "@/lib/format";
import { AGENT_KINDS, AGENTS, CHANNELS } from "@/lib/names";
import { useMe, useSend } from "@/lib/queries";
import type { AgentKind, ChannelKind } from "@/lib/types";
import type { RunReport } from "./agents";

const STEPS = ["Your store", "Channels", "Guardrails", "Products"];
const CHANNEL_NAMES: Record<ChannelKind, string> = { online: "Online store", amazon: "Amazon", tiktok: "TikTok Shop", assistants: "AI assistants", wholesale: "Wholesale" };

export function OnboardingPage() {
  const me = useMe().data!;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const send = useSend<RunReport>();
  const f = useForm({
    prefix: me.store.order_prefix, goal: "30000", channels: ["online"] as ChannelKind[], agents: AGENT_KINDS as AgentKind[],
    order: "2500", refund: "75", price: "10", alone: false, sample: true,
  });
  const v = f.values;
  const toggle = <T extends string>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const check = () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!/^[a-z0-9]{1,5}$/i.test(v.prefix.trim())) e.prefix = "Use 1 to 5 letters or digits.";
      if (!(toCents(v.goal) >= 100)) e.goal = "Enter an amount of at least $1.";
    }
    if (step === 1 && !v.channels.length) e.channels = "Pick at least one.";
    if (step === 2) {
      if (Number.isNaN(toCents(v.order))) e.order = "Enter an amount, or 0 to always be asked.";
      if (Number.isNaN(toCents(v.refund))) e.refund = "Enter an amount, or 0 to always be asked.";
      if (!/^\d+$/.test(v.price) || Number(v.price) > 90) e.price = "Enter 0 to 90.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const next = () => {
    if (!check()) return;
    if (step < 3) return setStep(step + 1);
    send.mutate(
      { path: "/store/setup", body: { order_prefix: v.prefix, goal_cents: toCents(v.goal), channels: v.channels, order_limit_cents: toCents(v.order), refund_limit_cents: toCents(v.refund), price_percent: Number(v.price), agents: v.agents, alone: v.alone, sample: v.sample } },
      { onSuccess: (r) => { toast.success("Your store is open", { description: r.raised ? `Your agents wrote ${plural(r.raised, "slip")} for you.` : undefined }); } },
    );
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 py-6 sm:px-6 sm:py-8">
      <Logo />
      <ol className="mt-8 grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={cn("border-t-3 pt-2 text-sm", i <= step ? "border-brand" : "border-line text-soft", i === step && "font-semibold")}>
            <span className="flex items-center gap-1.5">{i < step && <Check className="size-4 text-good" aria-label="Done" />}<span className="max-sm:sr-only">{s}</span></span>
          </li>
        ))}
      </ol>
      <form noValidate onSubmit={(e) => { e.preventDefault(); next(); }} className="mt-8 flex flex-1 flex-col">
        {step === 0 && (
          <Step title={`Set up ${me.store.name}`} note="You can change all of this later in Settings.">
            <TextField label="Order prefix" autoFocus hint={`Your orders look like ${v.prefix.toUpperCase() || "AB"}-1001`} error={errors.prefix} className="max-w-xs" {...f.text("prefix")} />
            <TextField label="Weekly sales goal" before="$" inputMode="decimal" hint="The home page shows how close you are" error={errors.goal} className="max-w-xs" {...f.text("goal")} />
          </Step>
        )}
        {step === 1 && (
          <Step title="Where do you sell?" note="This sets the fees used for your margins. No account is linked.">
            <ul className="grid gap-2">
              {(Object.keys(CHANNELS) as ChannelKind[]).map((k) => {
                const { icon: Icon, about } = CHANNELS[k];
                const on = v.channels.includes(k);
                return <li key={k}><label className={cn("flex cursor-pointer items-center gap-4 rounded-xl bg-sheet lift p-4 ring-inset has-focus-visible:ring-3 has-focus-visible:ring-ring/50", on && "bg-brand-soft ring-2 ring-brand")}><Icon className="size-5 text-soft" aria-hidden /><span className="flex-1"><span className="block font-medium">{CHANNEL_NAMES[k]}</span><span className="text-sm text-soft">{about}</span></span><Checkbox checked={on} onCheckedChange={() => f.set("channels", toggle(v.channels, k))} /></label></li>;
              })}
            </ul>
            {errors.channels && <p role="alert" className="text-sm text-destructive">{errors.channels}</p>}
          </Step>
        )}
        {step === 2 && (
          <Step title="Set the limits" note="A slip that goes over a limit is marked, so you know where to look closer.">
            <ul className="overflow-hidden rounded-xl bg-sheet lift">
              {AGENT_KINDS.map((k) => (
                <li key={k} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b p-4 last:border-0">
                  <AgentMark kind={k} className="size-9" />
                  <span className="min-w-0 flex-1 basis-44"><span className="block font-medium">{AGENTS[k].name}</span><span className="text-sm text-soft">{AGENTS[k].job}</span></span>
                  {v.agents.includes(k) && k === "stock" && <TextField label="Order up to" before="$" inputMode="decimal" className="w-36" error={errors.order} {...f.text("order")} />}
                  {v.agents.includes(k) && k === "care" && <TextField label="Refund up to" before="$" inputMode="decimal" className="w-36" error={errors.refund} {...f.text("refund")} />}
                  {v.agents.includes(k) && k === "pricing" && <TextField label="Change prices by" after="%" inputMode="numeric" className="w-36" error={errors.price} {...f.text("price")} />}
                  <Switch aria-label={`${AGENTS[k].name} agent is on`} checked={v.agents.includes(k)} onCheckedChange={() => f.set("agents", toggle(v.agents, k))} />
                </li>
              ))}
            </ul>
            <SwitchField label="Let agents act alone under these limits" hint="Leave it off to sign everything yourself at first. You can turn it on for one agent at a time later." checked={v.alone} onChange={(x) => f.set("alone", x)} />
          </Step>
        )}
        {step === 3 && (
          <Step title="Start with something to look at?" note="Your agents need products and orders before they can find anything.">
            <div role="radiogroup" aria-label="Products" className="grid gap-2 sm:grid-cols-2">
              {([[true, "Sample data", "24 made-up products with weeks of orders, so you can try everything now."], [false, "Empty store", "Import your own products from a spreadsheet next."]] as const).map(([value, title, text]) => (
                <button key={title} type="button" role="radio" aria-checked={v.sample === value} onClick={() => f.set("sample", value)} className={cn("rounded-xl bg-sheet lift p-5 text-left outline-none ring-inset focus-visible:ring-3 focus-visible:ring-ring/50", v.sample === value && "bg-brand-soft ring-2 ring-brand")}><span className="block text-lg font-semibold">{title}</span><span className="mt-1 block text-sm text-soft">{text}</span></button>
              ))}
            </div>
            <p className="text-sm text-soft">{plural(v.channels.length, "channel")}, {plural(v.agents.length, "agent")} on, goal {usdRound(toCents(v.goal))} a week.</p>
          </Step>
        )}
        <div className="mt-8 flex justify-between gap-3">
          {step > 0 ? <Button type="button" size="lg" variant="ghost" disabled={send.isPending} onClick={() => { setErrors({}); setStep(step - 1); }}>Back</Button> : <span />}
          <SubmitButton busy={send.isPending} className="px-5">{step < 3 ? "Next" : send.isPending ? "Opening your store" : "Open store"}</SubmitButton>
        </div>
      </form>
    </main>
  );
}

function Step({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return <section className="grid gap-5"><header><h1 className="wide text-2xl font-semibold sm:text-3xl">{title}</h1><p className="mt-1.5 text-soft">{note}</p></header>{children}</section>;
}
