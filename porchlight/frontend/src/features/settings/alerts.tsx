"use client";

import { CalendarCheck2, CircleHelp, Clock4, type LucideIcon } from "lucide-react";
import { Card } from "@/components/shared/bits";
import { Checkbox } from "@/components/ui/checkbox";
import type { Alerts as AlertsType } from "@/gen/views";
import { act } from "@/lib/act";
import { useMe, useOwner } from "@/lib/hooks";
import { WAYS } from "@/lib/names";
import { api } from "@/store/api";
import { Reader } from "./shop";

const WHAT: { id: keyof AlertsType; icon: LucideIcon; name: string; about: string }[] = [
  { id: "waiting", icon: Clock4, name: "Somebody waits for you", about: "A customer wants to talk to a person, or asks for a price." },
  { id: "answers", icon: CircleHelp, name: "A new question", about: "Your team needs an answer it is allowed to use." },
  { id: "visits", icon: CalendarCheck2, name: "A visit", about: "Somebody booked, or cannot come." },
];
export function AlertSettings() {
  const me = useMe();
  const owner = useOwner();
  const [change] = api.useChangeShopMutation();
  if (!me) return null;
  const { alerts } = me.shop;
  const turn = (id: keyof AlertsType, way: AlertsType["waiting"][number], on: boolean) => void act(change({ alerts: { ...alerts, [id]: on ? [...alerts[id], way] : alerts[id].filter((w) => w !== way) } }), "Saved");
  return (
    <Card title="When should we tell you?" note="“Here” is the bell on every page. Texts go to the first person on your call list.">
      <table className="w-full text-sm">
        <thead><tr className="border-b text-xs text-soft"><th className="pb-2 text-left font-medium">What happens</th>{WAYS.map(([, name]) => <th key={name} className="w-16 pb-2 font-medium sm:w-24">{name}</th>)}</tr></thead>
        <tbody>
          {WHAT.map((w) => (
            <tr key={w.id} className="border-b last:border-0">
              <th scope="row" className="py-2.5 pr-4 text-left font-normal"><span className="flex items-center gap-2.5"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-well text-soft max-sm:hidden"><w.icon className="size-[1.125rem]" /></span><span><span className="block font-medium">{w.name}</span><span className="block text-soft">{w.about}</span></span></span></th>
              {WAYS.map(([way, name]) => <td key={way} className="text-center"><Checkbox className="mx-auto size-5" aria-label={`${w.name}: ${name}`} disabled={!owner} checked={alerts[w.id].includes(way)} onCheckedChange={(on) => turn(w.id, way, on)} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!owner && <Reader />}
    </Card>
  );
}
