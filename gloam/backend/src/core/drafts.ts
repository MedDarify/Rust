import type { DocBlock, DocBlockType } from '../views.js';

export const DRAFTS = ['email', 'plan', 'agenda', 'announcement', 'checklist', 'brief'] as const;
export type DraftKind = (typeof DRAFTS)[number];

const KINDS: [DraftKind, RegExp][] = [
  ['email', /\b(e-?mail|letter|message|reply|note) (?:to|for|about)\b|\be-?mail\b/],
  ['agenda', /\bagenda\b/],
  ['announcement', /\bannounce(ment)?\b|\bpress release\b/],
  ['checklist', /\bcheck ?list\b|\bto-?do list\b/],
  ['brief', /\bbrief\b|\bproposal\b|\bone-?pager\b/],
  ['plan', /\bplan\b/],
];
/** Is this a wish for a text? What kind, and about what? */
export function wantsDraft(question: string): { kind: DraftKind; topic: string; to: string } | null {
  const text = question.trim().replace(/[.!?]+$/, '');
  if (!/^(please |can you |could you |help me )*(write|draft|create|make|prepare|compose|start|outline)\b/i.test(text)) return null;
  const kind = KINDS.find(([, p]) => p.test(text.toLowerCase()))?.[0];
  if (!kind) return null;
  const about = /\b(?:about|on|regarding|announcing)\s+(.+)$/i.exec(text)?.[1] ?? (kind === 'email' ? undefined : /\bfor\s+(.+)$/i.exec(text)?.[1]);
  const to = kind === 'email' ? (/\bto\s+(?:the\s+|our\s+)?(.+?)(?=\s+(?:about|on|regarding|that|saying)\b|$)/i.exec(text)?.[1] ?? '') : '';
  // "a launch plan" says its topic before the kind
  const before = new RegExp(`\\b(?:a|an|the|our)\\s+(.{3,40}?)\\s+(?:${kind}|to-?do list|check ?list|proposal)\\b`, 'i').exec(text)?.[1];
  const topic = (about ?? before ?? '').replace(/^(the|our|my|a|an)\s+/i, '').trim();
  return { kind, topic: topic || 'this', to: to.trim() };
}

let n = 0;
export const blockId = () => `b${Date.now().toString(36)}${(n++ % 1296).toString(36).padStart(2, '0')}`;
export const block = (type: DocBlockType, text: string): DocBlock => ({ id: blockId(), type, text, ...(type === 'todo' && { done: false }) });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A first version with the right parts, and clear gaps where only the person knows the facts. */
export function draft(kind: DraftKind, topic: string, to: string, me: string): { title: string; blocks: DocBlock[] } {
  const T = topic === 'this' ? cap(kind) : cap(topic);
  const about = topic === 'this' ? '[topic]' : topic;
  const many = /\b(team|all|everyone|customers|clients|partners|staff|group)\b/i.test(to);
  const make = (title: string, ...parts: [DocBlockType, string][]) => ({ title, blocks: [block('title', title), ...parts.map(([t, s]) => block(t, s))] });
  if (kind === 'email')
    return make(T === 'Email' ? 'New email' : T, ['text', many || !to ? 'Hello everyone,' : `Hello ${cap(to)},`], ['text', `I am writing about ${about}. In one sentence: [what changes, or what you need].`], ['text', 'What this means for you: [the one thing to know or do], by [day].'], ['text', 'If something is unclear, reply to this message and I will help.'], ['text', `Best regards,\n${me}`]);
  if (kind === 'agenda')
    return make(`Agenda: ${T}`, ['text', 'Day and time: [add]. Length: 45 minutes. Please read the notes before we start.'], ['heading', 'What we decide today'], ['bullet', `The goal for ${about}`], ['bullet', 'Who does what, and until when'], ['heading', 'Order'], ['bullet', '5 min: where we stand'], ['bullet', '25 min: open questions, the hardest one first'], ['bullet', '10 min: decisions and names'], ['bullet', '5 min: what we tell the others'], ['heading', 'Before the meeting'], ['todo', 'Everyone adds one question to this page'], ['todo', 'Send the numbers around']);
  if (kind === 'announcement')
    return make(T, ['text', `Today we are happy to share ${about}.`], ['heading', 'What is new'], ['bullet', '[The most important change, in words a customer uses]'], ['bullet', '[The second one]'], ['heading', 'What it means for you'], ['text', '[One paragraph: what gets easier, and what stays the same.]'], ['heading', 'When'], ['text', 'From [day]. You do not have to do anything.'], ['note', 'Before you send this: check the day, the price and the name of the contact person.']);
  if (kind === 'checklist') return make(`Checklist: ${T}`, ['heading', 'Before'], ['todo', `Write down what "done" means for ${about}`], ['todo', 'Name one person who decides'], ['todo', 'Collect the files in one project'], ['heading', 'During'], ['todo', 'Check the numbers with a second person'], ['todo', 'Tell everyone who is affected'], ['heading', 'After'], ['todo', 'Write down what to do differently next time']);
  if (kind === 'brief')
    return make(`Brief: ${T}`, ['heading', 'The problem'], ['text', `[Who has the problem that ${about} solves, and how do we know?]`], ['heading', 'The idea'], ['text', '[Two or three sentences.]'], ['heading', 'How we know it worked'], ['bullet', '[A number, from today\'s value to the goal]'], ['heading', 'Not part of this'], ['bullet', '[What we leave out on purpose]'], ['heading', 'Cost and time'], ['text', '[People, money, weeks]']);
  const title = /\bplan\b/i.test(T) || topic === 'this' ? T : `${T} plan`;
  return make(title, ['text', `Goal: [what should be true when ${about} is finished, with a number and a day].`], ['heading', 'This week'], ['todo', 'Agree on the goal and the last day'], ['todo', 'List what is missing, and who has it'], ['heading', 'Next'], ['todo', `Do the riskiest part of ${about} first`], ['todo', 'Show a first version to two people from outside'], ['todo', 'Prepare the message to everyone who is affected'], ['heading', 'Last week'], ['todo', 'Test everything once from start to end'], ['todo', 'Decide who answers questions on the day'], ['note', 'Risks: [what could stop this, and what you do then].']);
}

/** Lines from a model or a file become blocks. */
export function toBlocks(markdown: string): DocBlock[] {
  return markdown.split('\n').flatMap((raw): DocBlock[] => {
    const line = raw.trim();
    if (!line) return [];
    const m = /^(#{1,6}|[-*•]\s*\[( |x|X)\]|[-*•]|>)\s*(.*)$/.exec(line);
    if (!m) return [block('text', line)];
    if (m[1] === '#') return [block('title', m[3])];
    if (m[1].startsWith('#')) return [block('heading', m[3])];
    if (m[1] === '>') return [block('note', m[3])];
    if (m[2] !== undefined) return [{ ...block('todo', m[3]), done: m[2] !== ' ' }];
    return [block('bullet', m[3])];
  });
}
export const toMarkdown = (blocks: DocBlock[]) => blocks.map((b) => ({ title: `# ${b.text}`, heading: `## ${b.text}`, text: b.text, bullet: `- ${b.text}`, todo: `- [${b.done ? 'x' : ' '}] ${b.text}`, note: `> ${b.text}` })[b.type]).join('\n\n').replace(/^(- .*)\n\n(?=- )/gm, '$1\n');
