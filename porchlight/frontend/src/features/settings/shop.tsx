"use client";

import { LampDesk } from "lucide-react";
import { cn } from "cn";
import { Card } from "@/components/shared/bits";
import { AreaField, errorOf, otherError, PickField, TextField, useForm } from "@/components/shared/form";
import { Lights } from "@/components/shell/lights";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Hours, ShopView } from "@/gen/views";
import { act } from "@/lib/act";
import { useMe, useOwner } from "@/lib/hooks";
import { WEEK, WEEKDAYS } from "@/lib/names";
import { fieldTime, minuteFrom } from "@/lib/time";
import { zones } from "@/lib/zones";
import { api } from "@/store/api";

export function ShopSettings() {
  const me = useMe();
  if (!me) return null;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <About shop={me.shop} />
      <div className="grid content-start gap-4">
        <OpenHours key={JSON.stringify(me.shop.hours)} hours={me.shop.hours} />
        <Card title="The light switch" note="Going on holiday? With the lights out nobody answers, writes or calls."><Lights /></Card>
      </div>
    </div>
  );
}

export const Reader = () => <p className="flex items-center gap-2 rounded-xl bg-panel p-3 text-sm text-soft"><LampDesk aria-hidden className="size-4" />Only the owner can change this.</p>;

function About({ shop }: { shop: ShopView }) {
  const owner = useOwner();
  const { values, text, set } = useForm({ name: shop.name, owner: shop.owner, phone: shop.phone, website: shop.website, address: shop.address, about: shop.about, timezone: shop.timezone });
  const [change, { isLoading, error }] = api.useChangeShopMutation();
  const e = (f: string) => errorOf(error, f);
  return (
    <Card title="About the shop" note="Your AI team tells customers what stands here." className="h-fit">
      <form className="grid gap-4" noValidate onSubmit={(x) => (x.preventDefault(), void act(change(values), "Saved. Your team knows it now."))}>
        <fieldset disabled={!owner} className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name of the shop" maxLength={60} error={e("name")} {...text("name")} />
          <TextField label="Who runs it?" error={e("owner")} {...text("owner")} />
          <TextField label="Phone" type="tel" error={e("phone")} {...text("phone")} />
          <TextField label="Website" error={e("website")} {...text("website")} />
          <TextField label="Address" className="sm:col-span-2" error={e("address")} {...text("address")} />
          <AreaField label="What do you do?" className="sm:col-span-2" maxLength={400} hint="One or two sentences, the way you would say it on the phone." error={e("about")} {...text("about")} />
          <PickField label="Time zone" className="sm:col-span-2" value={values.timezone} onChange={(z) => set("timezone", z)} options={zones(shop.timezone)} error={e("timezone")} />
        </fieldset>
        {otherError(error, Object.keys(values)) && <p role="alert" className="text-sm text-destructive">{otherError(error, Object.keys(values))}</p>}
        {owner ? <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={isLoading}>Save</Button> : <Reader />}
      </form>
    </Card>
  );
}

function OpenHours({ hours }: { hours: Hours }) {
  const owner = useOwner();
  const { values, set } = useForm<{ hours: Hours }>({ hours });
  const [change, { isLoading }] = api.useChangeShopMutation();
  const put = (d: number, h: Hours[number]) => set("hours", values.hours.map((x, i) => (i === d ? h : x)));
  const dirty = JSON.stringify(values.hours) !== JSON.stringify(hours);
  return (
    <Card title="Opening hours" note="Visits are only offered inside these hours.">
      <form className="grid gap-4" onSubmit={(e) => (e.preventDefault(), void act(change({ hours: values.hours }), "Saved"))}>
        <ul className="grid">
          {WEEK.map((d) => {
            const h = values.hours[d];
            const time = "ring-focus h-9 rounded-lg border border-input bg-sheet px-2 text-sm tabular-nums disabled:opacity-60";
            return (
              <li key={d} className="flex h-13 items-center gap-2.5 border-b last:border-0">
                <Switch aria-label={`Open on ${WEEKDAYS[d]}`} checked={!!h} disabled={!owner} onCheckedChange={(on) => put(d, on ? { from: 540, to: 1020 } : null)} />
                <span className={cn("w-24 text-sm font-medium", !h && "text-soft")}><span className="max-sm:hidden">{WEEKDAYS[d]}</span><span className="sm:hidden">{WEEKDAYS[d].slice(0, 3)}</span></span>
                {h ? <span className="ml-auto flex items-center gap-2 text-sm text-soft"><input type="time" step={900} aria-label={`${WEEKDAYS[d]} from`} disabled={!owner} className={time} value={fieldTime(h.from)} onChange={(e) => e.target.value && put(d, { ...h, from: minuteFrom(e.target.value) })} />to<input type="time" step={900} aria-label={`${WEEKDAYS[d]} to`} disabled={!owner} className={time} value={fieldTime(h.to % 1440)} onChange={(e) => e.target.value && put(d, { ...h, to: minuteFrom(e.target.value) || 1440 })} /></span> : <span className="ml-auto text-sm text-soft">Closed</span>}
              </li>
            );
          })}
        </ul>
        {owner && <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={!dirty || isLoading}>Save the hours</Button>}
      </form>
    </Card>
  );
}
