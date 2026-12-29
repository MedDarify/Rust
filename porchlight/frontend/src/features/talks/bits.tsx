import Link from "next/link";
import { ChannelTag, Dot, KindMark, Tag } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import type { TalkLine, VisitView } from "@/gen/views";
import { cn } from "cn";
import { CHANNELS, OUTCOMES, VISITS } from "@/lib/names";
import { clock, day, lengthLong, minuteText, short } from "@/lib/time";

/** One conversation in a list. */
export function TalkItem({ talk: t, here, withPerson = true }: { talk: TalkLine; here?: boolean; withPerson?: boolean }) {
  return (
    <Link href={`/app/conversations/${t.id}`} aria-current={here ? "true" : undefined} className={cn("ring-focus flex items-start gap-2.5 rounded-xl p-2.5", here ? "bg-moss-soft" : "hover:bg-panel")}>
      {withPerson ? <Face face={t.person?.face ?? null} className="size-10" /> : <KindMark kind={CHANNELS[t.channel]} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2"><span className="truncate font-medium">{withPerson ? (t.person?.name ?? "Website visitor") : CHANNELS[t.channel].talk}</span>{t.live && <span className="flex items-center gap-1 text-xs font-medium text-moss-ink"><Dot on className="animate-pulse" />Now</span>}<time className="ml-auto shrink-0 text-xs text-soft">{short(t.startedAt)}</time></span>
        <span className="mt-0.5 line-clamp-2 text-sm text-soft">{t.short || t.subject || "Just started"}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">{withPerson && <ChannelTag channel={t.channel} />}{!t.live && <Tag tone={OUTCOMES[t.outcome].tone}>{OUTCOMES[t.outcome].name}</Tag>}{t.closed && <Tag>After hours</Tag>}{t.test && <Tag>Test</Tag>}{t.channel === "PHONE" && !t.live && <span className="text-xs text-soft">{lengthLong(t.seconds)}</span>}</span>
      </span>
    </Link>
  );
}
export function VisitItem({ visit: v }: { visit: VisitView }) {
  return (
    <Link href={`/app/calendar?day=${v.day}&visit=${v.id}`} className="ring-focus flex items-center gap-2.5 rounded-xl p-2.5 hover:bg-panel">
      <span className="figure grid w-14 shrink-0 justify-items-center rounded-lg bg-email-soft py-1 text-sm leading-tight font-semibold text-email">{day(v.start).split(", ")[1]}<span className="text-[0.6875rem] font-medium">{minuteText(v.minute)}</span></span>
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.title}</span><span className="block truncate text-sm text-soft">{v.place || `Until ${clock(v.end)}`}</span></span>
      <Tag tone={VISITS[v.state].tone}>{VISITS[v.state].name}</Tag>
    </Link>
  );
}
