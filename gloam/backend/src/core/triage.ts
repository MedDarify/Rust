import type { MailLabel } from '../views.js';

export type Letter = { name: string; address: string; subject: string; body: string };
export type Sorted = { label: MailLabel; urgent: boolean; why: string; careful: string | null };

const NEWS = /\b(unsubscribe|newsletter|weekly digest|receipt|your order|no-?reply|webinar|% off|sale ends)\b/i;
const ASK = /\?|\b(could you|can you|please (?:send|confirm|let|check|sign|approve|reply)|let me know|waiting for|need your|your approval|by (?:monday|tuesday|wednesday|thursday|friday|tomorrow|today|the end))\b/i;
const HURRY = /\b(urgent|asap|today|tomorrow|overdue|days late|immediately|deadline|broken|stopped working|cancel)\b/i;
/** Subjects an agent never answers without a person. */
const CAREFUL: [RegExp, string][] = [
  [/\b(contract|terms|renewal|clause|agreement|sign(?:ed|ing)? the)\b/i, 'it is about a contract'],
  [/\b(refund|invoice|payment|discount|price|overdue|\$\s?\d)/i, 'it is about money'],
  [/\b(complain|unacceptable|disappointed|lawyer|legal|cancel)/i, 'the person is not happy'],
  [/\b(salary|sick|resign|personal)/i, 'it is personal'],
];

/** Sorts one letter. The rules are the same every time, so a person can check them. */
export function sort(m: Letter): Sorted {
  const text = `${m.subject}\n${m.body}`;
  if (NEWS.test(`${m.address} ${text}`)) return { label: 'NEWS', urgent: false, why: 'Newsletter or receipt', careful: null };
  const urgent = HURRY.test(text);
  if (!ASK.test(m.body) && !/\?/.test(m.subject)) return { label: 'FYI', urgent: false, why: 'Tells you something, asks for nothing', careful: null };
  return { label: 'REPLY', urgent, why: urgent ? 'Asks for an answer soon' : 'Asks for an answer', careful: CAREFUL.find(([p]) => p.test(text))?.[1] ?? null };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0];
/** The question in a letter, to answer that and nothing else. */
export const question = (body: string) => /([^.!?\n]*\?)/.exec(body)?.[1].trim() ?? '';

/** A first answer. It promises nothing the person has not said. */
export function reply(m: Letter, me: string): string {
  const text = `${m.subject} ${m.body}`.toLowerCase();
  const hello = `Hello ${firstName(m.name)},`;
  const end = `Best regards,\n${me}`;
  const middle = /\b(contract|terms|renewal|agreement)\b/.test(text)
    ? 'Thank you for sending the draft. I have read it and I am checking the terms with our finance team. You will have a clear answer from me before the end of the week.'
    : /\b(invoice|payment|overdue)\b/.test(text)
      ? 'Thank you for the reminder. I am checking this invoice with our accounts today, and I will tell you the day of the payment as soon as I know it.'
      : /\b(refund|broken|damaged|stopped working|disappointed)\b/.test(text)
        ? 'I am sorry that this happened. Please send me a photo and the order number, so that I can solve it today.'
        : /\b(meeting|call|thursday|friday|monday|tuesday|wednesday|reschedule|move|slot)\b/.test(text)
          ? 'Thank you for your message. The new time should work for me. I will confirm it in the calendar today.'
          : /\b(quote|price|offer|order)\b/.test(text)
            ? 'Thank you for your interest. I am preparing an offer with prices and delivery times, and you will have it within two working days.'
            : 'Thank you for your message. I have read it and will come back to you with an answer within two working days.';
  return `${hello}\n\n${middle}\n\n${end}`;
}
