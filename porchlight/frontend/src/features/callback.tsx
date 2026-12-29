"use client";

import { Check, CircleHelp, Mail, Phone } from "lucide-react";
import { useState } from "react";
import { Face } from "@/components/shared/face";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { PersonLine } from "@/gen/views";
import { act } from "@/lib/act";
import { isNobody, shortName, wants } from "@/lib/format";
import { when } from "@/lib/time";
import { api } from "@/store/api";

type Props = { person: PersonLine; variant?: React.ComponentProps<typeof Button>["variant"]; size?: React.ComponentProps<typeof Button>["size"]; className?: string };
/** The button to call somebody back, and the small window with everything one needs on the phone. */
export function CallBack({ person: p, variant, size, className }: Props) {
  const [open, setOpen] = useState(false);
  const byMail = !p.phone && !!p.email;
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>{byMail ? <Mail /> : <Phone />}{byMail ? `Write to ${shortName(p.name)}` : `Call ${shortName(p.name)}`}</Button>
      <Dialog open={open} onOpenChange={setOpen}>{open && <Inside person={p} done={() => setOpen(false)} />}</Dialog>
    </>
  );
}
function Inside({ person: p, done }: { person: PersonLine; done: () => void }) {
  const { data } = api.usePersonQuery(p.id);
  const [change, { isLoading }] = api.useChangePersonMutation();
  return (
    <DialogContent className="sm:max-w-md">
      <div className="flex items-center gap-2.5 pr-8">
        <Face face={p.face} className="size-12" />
        <div className="min-w-0"><DialogTitle className="text-lg font-semibold">{p.name}</DialogTitle><DialogDescription>{p.step || "Nothing is open here"}{p.stepBy && `, before ${when(p.stepBy)}`}</DialogDescription></div>
      </div>
      {p.want && <p className="rounded-xl bg-moss-soft p-3 text-[0.9375rem] font-medium text-moss-ink">{wants(p.want)}</p>}
      {!!data?.asks.length && <div className="grid gap-1.5"><p className="font-medium">Ask {isNobody(p.name) ? "this" : `${shortName(p.name)} this`} too</p><ul className="grid gap-1.5">{data.asks.map((a) => <li key={a} className="flex items-center gap-2"><CircleHelp aria-hidden className="size-4 text-warn" />{a}</li>)}</ul></div>}
      <div className="grid gap-2">
        {p.phone && <Button size="lg" nativeButton={false} render={<a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} />}><Phone />{p.phone}</Button>}
        {p.email && <Button size="lg" variant={p.phone ? "outline" : "default"} nativeButton={false} render={<a href={`mailto:${p.email}`} />}><Mail />{p.email}</Button>}
        {!p.phone && !p.email && <p className="rounded-xl bg-panel p-3 text-soft">There is no phone number and no email address yet.</p>}
        {p.waitingSince && <Button size="lg" variant="soft" disabled={isLoading} onClick={async () => { if (await act(change({ id: p.id, waiting: false }), `Done. ${isNobody(p.name) ? "Nobody" : shortName(p.name)} is waiting no longer.`)) done(); }}><Check />Done, we have talked</Button>}
      </div>
    </DialogContent>
  );
}
