"use client";

import { CalendarCheck2, CalendarX2, Check, MapPin, Phone, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Failed, Loading } from "@/components/shared/bits";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import type { VisitState } from "@/gen/views";
import { act } from "@/lib/act";
import { api } from "@/store/api";

const SAYS: Record<VisitState, (shop: string) => { title: string; note: string }> = {
  BOOKED: (shop) => ({ title: "Is this still good for you?", note: `${shop} would like to know before they set out.` }),
  CONFIRMED: () => ({ title: "Great, see you then.", note: "Something came up? You can still say so here." }),
  CANCELLED: (shop) => ({ title: "The visit is cancelled.", note: `${shop} knows about it and gets in touch about a new time.` }),
  DONE: () => ({ title: "This visit is over.", note: "Thank you for having us." }),
};
/** The page behind the link in a reminder. It needs no sign-in. */
export function VisitAnswer({ token }: { token: string }) {
  const q = api.useVisitPageQuery(token);
  const [answer, { isLoading }] = api.useAnswerVisitMutation();
  const say = async (coming: boolean) => {
    if (await act(answer({ token, coming }))) void q.refetch();
  };
  const v = q.data;
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 p-4">
      {q.error ? <Failed error={q.error} home={false} /> : !v ? <Loading rows={1} height="h-96" /> : (
        <>
          <section className="card grid gap-4 p-4 sm:p-8">
            <p className="text-soft">Hi {v.name}, {v.shop} {v.state === "DONE" ? "visited" : "visits"} you:</p>
            <div className={`grid gap-2 rounded-xl p-4 transition-colors duration-500 ${v.state === "CONFIRMED" ? "bg-moss-soft" : v.state === "CANCELLED" ? "bg-well" : "bg-email-soft"}`}>
              <p className={`display text-[1.75rem] ${v.state === "CANCELLED" ? "text-soft line-through" : ""}`}>{v.label}</p>
              <p className="font-medium">{v.title}</p>
              {v.place && <p className="flex items-center gap-2 text-sm text-soft"><MapPin aria-hidden className="size-4" />{v.place}</p>}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={v.state} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid gap-4" aria-live="polite">
                <div className="flex items-start gap-2.5">{v.state === "CONFIRMED" ? <CalendarCheck2 aria-hidden className="mt-0.5 size-5 text-moss" /> : v.state === "CANCELLED" ? <CalendarX2 aria-hidden className="mt-0.5 size-5 text-soft" /> : null}<div><h1 className="text-lg font-semibold">{SAYS[v.state](v.shop).title}</h1><p className="text-soft">{SAYS[v.state](v.shop).note}</p></div></div>
                {(v.state === "BOOKED" || v.state === "CONFIRMED") && <div className="grid gap-2 sm:grid-cols-2">{v.state === "BOOKED" && <Button size="lg" disabled={isLoading} onClick={() => void say(true)}><Check />Yes, see you then</Button>}<Button size="lg" variant="outline" disabled={isLoading} onClick={() => void say(false)}><X />I can’t make it</Button></div>}
              </motion.div>
            </AnimatePresence>
          </section>
          <footer className="flex flex-wrap items-center justify-between gap-4 px-1 text-sm text-soft"><Logo className="text-ink" />{v.phone && <a href={`tel:${v.phone.replace(/[^\d+]/g, "")}`} className="ring-focus flex items-center gap-1.5 rounded-sm font-medium text-ink"><Phone aria-hidden className="size-4" />{v.phone}</a>}</footer>
        </>
      )}
    </main>
  );
}
