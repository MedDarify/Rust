import type { ReplyData } from '../shared/events.js';
import type { Mark, Outcome } from '../views.js';
import { sentence, theirs } from './words.js';

export type Story = { marks: Mark[]; outcome: Outcome; short: string };

/** What the owner sees of a talk without reading it: the moments that matter, the outcome and one line. */
export function tell(story: Story, reply: ReplyData, extra: { second: number; question?: string; booked?: string }): Story {
  const labels: string[] = [];
  const again = new Set(story.marks.map((m) => m.label));
  if (reply.learned?.want) labels.push(`Wants ${theirs(reply.learned.want)}`);
  if (extra.question) labels.push(`Asks: ${extra.question}`);
  if (reply.question) labels.push(`Asks something new: ${reply.question.text}`);
  if (extra.booked) labels.push(`Booked for ${extra.booked}`);
  else if (reply.handover && !reply.question) labels.push(reply.handover.step);
  if (reply.leaveAlone) labels.push('Wants to be left alone');
  const marks = [...story.marks, ...labels.filter((l) => !again.has(l)).map((label) => ({ label, second: extra.second }))];
  const outcome: Outcome = extra.booked || story.outcome === 'BOOKED' ? 'BOOKED' : reply.handover || story.outcome === 'HANDED' ? 'HANDED' : 'ANSWERED';
  const short = marks.length ? marks.slice(0, 1).concat(marks.slice(1).slice(-2)).map((m) => sentence(m.label)).join(' ') : story.short;
  return { marks, outcome, short };
}
