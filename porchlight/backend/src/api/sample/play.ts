import { pickUp } from '../../core/defaults.js';
import type { Random } from '../../core/random.js';
import { tell, type Story } from '../../core/talk.js';
import { named } from '../../core/words.js';
import { answer, type Team } from '../../helpers/builtin.js';
import type { Channel, Fact, Memory, Slot, Who } from '../../shared/events.js';

export type Played = Story & {
  lines: { who: Who; text: string; second: number; answerId?: string }[];
  memory: Memory;
  learned: { name?: string; phone?: string; email?: string; want?: string; facts: Fact[] };
  book?: { start: string; title: string };
  handover?: { step: string; ask: string[] };
  question?: { text: string; quote: string; suggestion: string; source: string };
  leaveAlone: boolean;
};
type Actor = { name: string; phone: string; email: string; known: boolean };
type Part = { lines: string[]; refuses?: boolean; bye: string; title?: string };

/** A pretend customer talks to the real built-in helper, so the sample conversations are exactly what the helper would say. */
export function play(channel: Channel, part: Part, actor: Actor, team: Team, free: Slot[], questionOf: (id: string) => string, r: Random): Played {
  const person = { name: actor.known ? actor.name : null, phone: actor.known || channel === 'PHONE' ? actor.phone : null, email: actor.known || channel === 'EMAIL' ? actor.email : null };
  const out: Played = { lines: [], marks: [], outcome: 'ANSWERED', short: '', memory: {}, learned: { facts: [] }, leaveAlone: false };
  const queue = [...part.lines];
  const history: { who: Who; text: string }[] = [];
  let second = 0;
  /** People need a while to type. On the phone it is the time to say it. */
  const takes = (who: Who, text: string) => Math.round(channel === 'PHONE' ? 1.5 + text.length / 14 : who === 'HELPER' ? 2 + text.length / 90 : channel === 'EMAIL' ? r.int(4, 15) : 6 + text.length / r.int(4, 7));
  if (channel === 'PHONE' && team.helper.greeting) {
    const text = pickUp(team.helper.greeting);
    history.push({ who: 'HELPER', text });
    out.lines.push({ who: 'HELPER', text, second });
    second += takes('HELPER', text);
  }
  for (let turn = 0; turn < 14; turn++) {
    const { asked, offered } = out.memory;
    let text: string;
    if (turn > 0 && asked === 'name') text = r.pick([actor.name, `It's ${actor.name}`, `My name is ${actor.name}`]);
    else if (turn > 0 && asked === 'contact') text = r.chance(0.6) ? actor.phone : actor.email;
    else if (offered?.length) text = part.refuses ? 'None of those work for me' : r.pick(['The first one is good', 'The second one, please', `${offered[offered.length - 1].label.replace(/^./, (c) => c.toUpperCase())} works for me`]);
    else text = queue.shift() ?? part.bye;
    if (channel === 'EMAIL' && turn > 0) second += r.int(20, 240) * 60;
    // On the phone and in a chat the first line comes at once.
    out.lines.push({ who: 'PERSON', text, second });
    second += turn === 0 && channel === 'CHAT' ? 1 : takes('PERSON', text);
    const reply = answer({ conversationId: '', messageId: '', channel, text, history: [...history], memory: out.memory, person: { ...person }, free }, team);
    out.memory = reply.memory;
    const { facts = [], ...learned } = reply.learned ?? {};
    Object.assign(out.learned, learned);
    out.learned.facts.push(...facts);
    for (const key of ['name', 'phone', 'email'] as const) person[key] ??= learned[key] ?? null;
    if (reply.book) out.book = { start: reply.book.start, title: part.title ?? reply.book.title };
    if (reply.handover) out.handover = reply.handover;
    if (reply.question) out.question = reply.question;
    if (reply.leaveAlone) out.leaveAlone = true;
    const story = { ...reply, ...(reply.handover && { handover: { ...reply.handover, step: named(reply.handover.step, actor.name) } }) };
    Object.assign(out, tell(out, story, { second, question: reply.answerId && questionOf(reply.answerId), booked: reply.book && free.find((f) => f.start === reply.book?.start)?.label }));
    history.push({ who: 'PERSON', text }, { who: 'HELPER', text: reply.text });
    out.lines.push({ who: 'HELPER', text: reply.text, second, ...(reply.answerId && { answerId: reply.answerId }) });
    second += takes('HELPER', reply.text);
    // One letter and one answer are often enough.
    if (reply.end || (channel === 'EMAIL' && !queue.length && !reply.memory.offered && !reply.memory.asked)) break;
  }
  return out;
}
