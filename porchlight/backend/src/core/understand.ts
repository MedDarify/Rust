import type { Fact, Slot } from '../shared/events.js';
import { capital } from './words.js';

/** What a line says about the person, found without a language model. */
export function details(text: string) {
  const facts: Fact[] = [];
  const add = (label: string, value: string | undefined) => value && facts.push({ label, value: capital(value.trim()) });
  const phone = /\(?\+?(?:\d[\s().-]{0,2}){9,14}\d/.exec(text)?.[0].trim();
  const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(text)?.[0].toLowerCase();
  const name = /\b(?:[Mm]y name is|[Ii] am|[Ii]'m|[Tt]his is|[Ii]t's)\s+([A-Z][a-z]+(?:\s+[A-Z][A-Za-z'-]+)?)/.exec(text.replace(/’/g, "'"))?.[1];
  add('Budget', /(?:[$€£]\s?\d+(?:[,.]\d+)*(?:\s?k\b)?|\b\d+(?:[,.]\d+)*\s?(?:dollars|euros|pounds))/i.exec(text)?.[0]);
  add('Size', /\b\d+(?:\.\d+)?\s*(?:by|x)\s*\d+(?:\.\d+)?\s*(?:meters?|metres?|m|feet|foot|ft)?\b|\b\d+\s*(?:square|sq)\s*(?:meters?|metres?|m|feet|ft)\b/i.exec(text)?.[0]);
  add('Address', /\b\d{1,5}\s+(?:[A-Z][a-z]+\s){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Way|Court|Close|Hill|Row)\b(?:,?\s(?:in\s)?[A-Z][a-z]+)?/.exec(text)?.[0]);
  add('Date', /\b(?:before|by|until|on|for|in)\s+((?:the\s(?:first|second|last|end)\s(?:week\s)?of\s)?(?:early |mid |late )?(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s\d{1,2})?|spring|summer|autumn|fall|winter|next (?:week|month))\b/i.exec(text)?.[1]);
  return { ...(phone && phone.replace(/\D/g, '').length >= 9 && { phone }), ...(email && { email }), ...(name && { name }), facts };
}

const has = (pattern: RegExp) => (text: string) => pattern.test(text.toLowerCase().replace(/’/g, "'"));
export const says = {
  stop: has(/\b(leave me alone|stop (calling|texting|writing|emailing)|do(n't| not) (call|text|email|contact|write)( to)? me|unsubscribe|take me off)\b/),
  bye: has(/^(ok(ay)?[,.! ]*)?(no,? )?(thanks?|thank you|bye|goodbye|perfect|great|that'?s (all|it)|nothing else|see you)\b/),
  robot: has(/\b(are you|is this|am i (talking|speaking) (to|with)) (a |an )?(real |actual )?(robot|bot|ai|computer|machine|person|human)\b/),
  person: has(/\b((speak|talk) (to|with) (a |the )?(person|human|owner|someone|somebody|boss|manager|nora)|real person|call me back|someone (call|ring)|(can|could) (you|someone|somebody) call me)\b/),
  price: has(/\b(how much|price|pricing|cost|costs|quote|estimate|charge|expensive|rates?|fee|fees)\b/),
  /** "Do you work on Saturdays?" asks about the shop. "Can you come on Saturday?" asks for a visit. */
  habit: has(/\b(on|at|during) (a |the )?(weekends?|saturdays|sundays|a (saturday|sunday)|evenings?|(public )?holidays?|night)\b|\bon an? (saturday|sunday|evening)\b/),
  visit: has(/\b(visit|appointment|book|come (out|over|by|and (see|look))|take a look|have a look|look at (it|the|my)|stop by|pop round|when can you (come|start)|schedule)\b/),
  yes: has(/^(yes|yeah|yep|yup|sure|ok|okay|sounds good|that works|works for me|perfect|please do|great|fine|definitely)\b/),
  no: has(/^(no|nope|not really|none|neither|don't)\b/),
  hello: has(/^(hi|hello|hey|good (morning|afternoon|evening))[\s,.!]*(there|nora)?[\s,.!]*$/),
  want: has(/\b(i('d| would)? (need|want|like|love)|we('d| would)? (need|want|like|love)|i'm looking for|we're looking for|looking for|i was hoping|do you (do|make|build|offer|sell|have)|i have a (problem|question)|my .+ (is|are|has|have|keeps?) )/),
  question: (text: string) => text.includes('?') || /^\s*(who|what|when|where|which|why|how|do|does|did|can|could|is|are|will|would|should)\b/i.test(text),
};

/** What the person wants, as the start of a sentence: "a stone patio in the back yard". */
export function wish(text: string) {
  const m = /\b(?:i(?:'d| would)?(?: really)? (?:need|want|like|love)|we(?:'d| would)?(?: really)? (?:need|want|like|love)|(?:i'm |we're )?looking for|i was hoping(?: for)?|do you (?:do|make|build|offer|sell))\s+(?:to (?:have|get|book)\s+)?(.+?)(?:[.?!\n]|, (?:but|and can|is that)|$)/i.exec(text.replace(/’/g, "'"));
  const found = m?.[1].trim().replace(/^(?:to\s+)?/i, '');
  if (!found || found.length < 4) return null;
  return `${found.slice(0, 110)}`;
}

const NUMBERS = [/\b(second|2nd|number two)\b/, /\b(third|3rd|last|number three)\b/, /\b(first|1st|earliest|number one)\b/];
/** Which of the offered times the person means. */
export function choice(text: string, offered: Slot[]): Slot | null {
  const t = text.toLowerCase();
  if (says.no(text)) return null;
  const words = offered.map((s) => {
    const [day, hour] = s.label.toLowerCase().split(' at ');
    const n = /^\d+/.exec(hour)?.[0] ?? '';
    // The day has to stand as a word, and the hour must not be part of a longer number.
    return { s, day: new RegExp(`\\b${day}\\b`).test(t), hour: new RegExp(`(^|[^\\d:])${n}(?![\\d])`).test(t), half: hour.endsWith('am') || hour.endsWith('AM'.toLowerCase()) ? /\bmorning\b/.test(t) : /\bafternoon\b/.test(t) };
  });
  for (const fits of [words.filter((w) => w.day && (w.hour || w.half)), words.filter((w) => w.day), words.filter((w) => w.hour), words.filter((w) => w.half)]) if (fits.length === 1 || (fits.length > 1 && fits[0].day)) return fits[0].s;
  const i = NUMBERS.findIndex((n) => n.test(t));
  const slot = i >= 0 && offered[[1, 2, 0][i]];
  if (slot) return slot;
  return offered.length === 1 && says.yes(text) ? offered[0] : null;
}
