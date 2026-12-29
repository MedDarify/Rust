"use client";

import { BookOpenText, ChevronRight, type LucideIcon, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Mini } from "@/components/charts/contacts";
import { Blocks, Card, KindMark, Load, Open, PageHead } from "@/components/shared/bits";
import { Face, TradeMark } from "@/components/shared/face";
import { Switch } from "@/components/ui/switch";
import type { HelperView } from "@/gen/views";
import { act } from "@/lib/act";
import { count, plural } from "@/lib/format";
import { useMe, useOwner } from "@/lib/hooks";
import { HELPERS } from "@/lib/names";
import { minuteText } from "@/lib/time";
import { api } from "@/store/api";
import { AnswersBand } from "../home";

export function Team() {
  const me = useMe();
  const q = api.useTeamQuery();
  const answers = api.useAnswersQuery().data;
  if (!me) return null;
  const { rules, info, paused } = me.shop;
  return (
    <Blocks>
      <PageHead title="My AI team" note={paused ? "The lights are out. Nobody answers, writes or calls until you turn them on again." : "Six helpers. Each one does one job, and says only what you allowed."} />
      {!!answers?.waiting.length && <AnswersBand answers={answers.waiting} />}
      <Load q={q} rows={2} height="h-56">{(team) => <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{team.map((h) => <HelperCard key={h.id} helper={h} />)}</div>}</Load>
      <div className="grid gap-4 md:grid-cols-2">
        <Door icon={BookOpenText} href="/app/team/knowledge" title="Business info" note={`${plural(info.length, "fact")} about ${me.shop.name} and ${plural(answers?.approved.length ?? 0, "approved answer")}. Your team knows nothing else.`} />
        <Door icon={ShieldCheck} href="/app/team/rules" title="Contact rules" note={`Your team writes between ${minuteText(rules.from)} and ${minuteText(rules.to)}, at most ${rules.maxTries === 1 ? "once" : `${rules.maxTries} times`}, and never to somebody who said stop.`} />
      </div>
    </Blocks>
  );
}

function Door({ icon: Icon, href, title, note }: { icon: LucideIcon; href: string; title: string; note: string }) {
  return (
    <Link href={href} className="card ring-focus group flex items-center gap-4 p-4">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-moss-soft text-moss"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-sm text-soft">{note}</span></span>
      <ChevronRight aria-hidden className="size-4 text-soft transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function HelperSwitch({ helper: h }: { helper: HelperView }) {
  const [change] = api.useChangeHelperMutation();
  const owner = useOwner();
  const k = HELPERS[h.id];
  return <Switch checked={h.on} disabled={!owner} aria-label={`${k.name} is on`} onCheckedChange={(on) => void act(change({ id: h.id, on }), on ? `${k.name} works again` : `${k.name} has a break`)} />;
}

function HelperCard({ helper: h }: { helper: HelperView }) {
  const k = HELPERS[h.id];
  return (
    <Card flush className="gap-0 overflow-hidden">
      <div className="grid grid-cols-1 gap-4 p-4" style={{ background: k.soft }}>
        <div className="flex items-center gap-2.5"><KindMark kind={k} full /><h2 className="min-w-0 flex-1 truncate font-semibold">{k.name}</h2><HelperSwitch helper={h} /></div>
        <div className="flex min-h-11 items-center gap-2.5 rounded-xl bg-sheet p-2">
          {h.last ? <>{h.last.trade ? <TradeMark trade={h.last.trade} className="size-7 [&_svg]:size-3.5" /> : <Face face={h.last.face} className="size-7" />}<span className="min-w-0 text-[0.8125rem] leading-tight"><span className="block truncate font-medium">{h.last.name}</span><span className="block truncate text-soft">{h.last.line}</span></span></> : <span className="px-1 text-[0.8125rem] text-soft">Nothing to show yet</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-soft">{k.does}</p>
        <div className="mt-auto flex items-end justify-between gap-4">
          <p><span className="display figure block text-[1.75rem]">{count(h.today)}</span><span className="text-sm text-soft">{h.today === 1 ? k.unit[0] : k.unit[1]} today</span></p>
          <Mini values={h.last7} color={k.color} className="mb-1 ml-auto" />
          <Open href={`/app/team/${h.id}`}>Open</Open>
        </div>
      </div>
    </Card>
  );
}
