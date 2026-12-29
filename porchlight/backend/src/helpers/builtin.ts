import type { AnswerKnowledge, Heard, HelperId, HelperKnowledge, Memory, ReplyData, ShopKnowledge } from '../shared/events.js';
import { choice, details, says, wish } from '../core/understand.js';
import { firstName, rank, sentence, theirs, titleOf } from '../core/words.js';

export type Team = { shop: ShopKnowledge; helper: HelperKnowledge; answers: AnswerKnowledge[] };
export const HELPER_OF: Record<Heard['data']['channel'], HelperId> = { PHONE: 'phone', CHAT: 'chat', EMAIL: 'email', TEXT: 'reminders' };

/** From this score on, an approved answer fits the question. */
const FITS = 0.52;
const list = (labels: string[]) => (labels.length < 2 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}`);

/**
 * The helper that works without a language model. It follows the same rules as the other one:
 * it only uses approved answers, it never gives a price, and it asks the owner when it does not know.
 */
export function answer(heard: Heard['data'], team: Team): ReplyData {
  const { shop, helper } = team;
  const { text, channel, free } = heard;
  const memory: Memory = { ...heard.memory };
  const known = { ...heard.person };
  const learned: NonNullable<ReplyData['learned']> = {};
  const out: ReplyData = { conversationId: heard.conversationId, messageId: heard.messageId, text: '', by: 'Built-in helper', memory };
  const first = !heard.history.some((h) => h.who !== 'PERSON');

  // 1. Take down what the line says about the person.
  const found = details(text);
  for (const key of ['name', 'phone', 'email'] as const) if (found[key]) learned[key] = known[key] = found[key];
  if (memory.asked === 'name' && !known.name && /^\s*(it's\s+)?[a-z'-]+(\s+[a-z'-]+)?[\s.!]*$/i.test(text) && ![says.no, says.bye, says.yes, says.hello].some((is) => is(text))) learned.name = known.name = text.trim().replace(/^it's\s+/i, '').replace(/[.!]$/, '').replace(/\b\w/g, (c) => c.toUpperCase());
  if (found.facts.length) learned.facts = found.facts;
  const wanted = wish(text);
  if (wanted && !memory.want) memory.want = learned.want = wanted;
  const want = memory.want;
  // An email already starts with "Hi Paul,".
  const hi = first ? `${channel === 'EMAIL' && known.name ? helper.greeting.replace(/^(hi|hello)( there)?[,!.]\s*/i, '').replace(/^./, (c) => c.toUpperCase()) : helper.greeting} ` : '';
  const thanks = learned.name ? `Thank you, ${firstName(learned.name)}. ` : found.phone || found.email || found.facts.length ? 'Got it. ' : '';
  const reach = !!known.phone || !!known.email;

  const done = (reply: string, more: Partial<ReplyData> = {}) => {
    const body = `${hi}${reply}`.trim();
    return { ...out, ...more, memory, text: channel === 'EMAIL' ? `${known.name ? `Hi ${firstName(known.name)},\n\n` : ''}${body}\n\n${helper.signature}` : body, ...(Object.keys(learned).length && { learned }) };
  };
  const hand = (step: string, ask: string[] = []) => {
    memory.handed = true;
    return { step, ask };
  };
  /** The same question to everybody whom the owner has to call: how can we reach you? */
  const contact = () => {
    if (!known.name) { memory.asked = 'name'; return ' May I have your name?'; }
    if (!reach && helper.askContact) { memory.asked = 'contact'; return ' What is the best phone number or email for you?'; }
    memory.asked = undefined;
    return '';
  };
  const offer = (lead: string) => {
    memory.offered = free;
    memory.asked = undefined;
    return done(`${lead} The next free times are ${list(free.map((s) => s.label))}. Which one suits you?`);
  };
  const who = known.name ? firstName(known.name) : 'them';
  /** Somebody who wrote and left no number gets a letter back and not a call. */
  const write = channel === 'EMAIL' && !known.phone;
  const step = (rest: string) => `${write ? 'Write to' : 'Call'} ${who} ${rest}`;
  const back = write ? `Write back to ${who}` : `Call ${who} back`;

  // 2. What do they want from us right now?
  if (says.stop(text)) return done('Of course. We will not contact you again. Have a good day.', { leaveAlone: true, end: true });
  if (says.robot(text)) return done(`I am an AI helper at ${shop.name}, not a person. I can answer questions and book a visit, and ${shop.owner} calls back whenever you prefer to talk to a person.`);

  if (memory.offered?.length) {
    const slot = choice(text, memory.offered);
    if (slot) {
      memory.offered = undefined;
      memory.booked = slot.label;
      return done(`Done, you are booked for ${slot.label}. ${shop.owner}'s team will come to you.${contact()}`, { book: { start: slot.start, title: titleOf(want) } });
    }
    if (says.no(text)) {
      memory.offered = undefined;
      return done(`No problem. ${shop.owner} will call you to find a better time.${contact()}`, { handover: hand(`Find a time with ${who}`) });
    }
  }
  if (says.person(text)) return done(`Of course. ${shop.owner} will ${write ? 'write' : 'call'} you back personally.${contact()}`, { handover: hand(back) });
  if (says.price(text)) return done(`${thanks}${shop.owner} gives all the prices personally, so you get a number you can count on. ${shop.owner} will ${write ? 'write to' : 'call'} you today.${contact()}`, { handover: hand(step('with a price'), want ? [] : ['What exactly is it for?']) });

  // 3. A question: an approved answer, or the owner has to look at it.
  // Only the sentence that asks counts: "My name is Paul. How can I pay?" is about paying.
  const asked = text.includes('?') ? sentence(text.replace(/^.*[.!]\s+(?=[^.!]*\?)/s, '').replace(/^((hi|hello|hey|and|also|oh|ok|okay|so|but|there)[,!. ]+)+/i, '')) : text;
  const best = rank(asked, team.answers, (a) => [a.question, ...a.quotes])[0];
  if (says.question(text) && best && best.score >= FITS) {
    memory.misses = 0;
    const next = memory.booked || memory.handed ? '' : want && helper.book && free.length ? ' Would you like someone to come and have a look?' : ' Is there anything else you would like to know?';
    return done(`${thanks}${best.item.text}${next}`, { answerId: best.item.id });
  }
  if ((says.visit(text) && !says.habit(text)) || (says.yes(text) && want && !memory.booked && !memory.handed)) {
    if (helper.book && free.length && !memory.booked) return offer(`${thanks}Gladly.`);
    if (!memory.booked) return done(`${thanks}${shop.owner} plans the visits personally and will call you.${contact()}`, { handover: hand(`Plan a visit with ${who}`) });
  }
  if (says.question(text) && !(wanted && !/\?\s*$/.test(text)) && !memory.asked) {
    const fact = rank(asked, shop.info, (i) => [i.topic, i.text])[0];
    const good = fact && fact.score >= 0.3 ? fact.item : null;
    return done(`That is a good question, and I want to give you the right answer. I will check with ${shop.owner} and we will get back to you.${contact()}`, {
      question: { text: sentence(asked).replace(/\.$/, '?'), quote: text.slice(0, 160), suggestion: good?.text ?? '', source: good?.source ?? '' },
      handover: hand(`Answer ${who === 'them' ? 'the' : `${who}'s`} question`),
    });
  }
  if (says.hello(text)) return done(first ? 'How can I help?' : 'Hello again. How can I help?');

  // 4. The talk goes on: details first, then a visit.
  if (memory.asked && (learned.name || learned.phone || learned.email)) {
    const ask = contact();
    if (ask) return done(`Thank you${learned.name ? `, ${firstName(learned.name)}` : ''}.${ask}`);
    return done(`Thank you${known.name ? `, ${firstName(known.name)}` : ''}. ${memory.booked ? `See you ${memory.booked}.` : `${shop.owner} will be in touch today.`} Is there anything else?`);
  }
  if (says.bye(text) || (says.no(text) && (memory.handed || memory.booked))) return done(`${memory.booked ? `Thank you. See you ${memory.booked}.` : `Thank you for contacting ${shop.name}.`} Have a good day.`, { end: true });
  if (wanted && !learned.facts?.length) {
    memory.asked = 'details';
    return done(`That sounds like a job for us. How big is it, and when should it be ready?`);
  }
  if (want && !memory.booked && !memory.handed) return helper.book && free.length ? offer(`${thanks || 'Got it. '}Someone from the team should have a look at the place.`) : done(`${thanks}${shop.owner} will ${write ? 'write to' : 'call'} you about it.${contact()}`, { handover: hand(step(`about ${theirs(want)}`)) });
  if (memory.asked && says.no(text)) { memory.asked = undefined; return done(`That is fine. ${shop.owner} will look at it.`); }
  memory.misses = (memory.misses ?? 0) + 1;
  if (memory.misses > 1 && !memory.handed) return done(`I would rather have ${shop.owner} talk to you about this.${contact()}`, { handover: hand(back) });
  return done(`${thanks}${memory.handed ? `I will pass that on to ${shop.owner}. Is there anything else?` : 'Could you tell me a little more about what you need?'}`);
}
