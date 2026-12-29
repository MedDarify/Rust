import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import type { Heard } from '../shared/events.js';
import type { Team } from './builtin.js';
import { answerWithClaude } from './claude.js';

/** Claude itself is not called here. The tests show what we send and what we do with an answer, not how good it is. */
const team: Team = {
  shop: { name: 'Fernhill Gardens', owner: 'Nora', phone: '', about: 'We look after gardens.', timezone: 'UTC', hours: [], info: [{ topic: 'pond', text: 'We build small ponds.', source: 'Website' }], paused: false },
  helper: { id: 'chat', on: true, greeting: 'Hi!', signature: 'Your AI helper', book: true, askContact: true, hoursBefore: 24 },
  answers: [{ id: 'a1', question: 'What is a voucher?', text: 'Vouchers start at $25.', quotes: [] }],
};
const free = [{ start: '2026-06-03T09:00:00.000Z', label: 'tomorrow at 9 AM' }];
const heard: Heard['data'] = { conversationId: 'c', messageId: 'm', channel: 'CHAT', text: 'Tomorrow at 9 is good', history: [{ who: 'PERSON', text: 'I need a hedge' }], memory: { want: 'a hedge', offered: free }, person: { name: null, phone: null, email: null }, free };
const empty = { text: 'Done!', answer_id: '', learned: { name: '', phone: '', email: '', want: '', facts: [] }, book: '', offered: false, handover: '', ask_next: [], new_question: '', suggestion: '', leave_alone: false, end: false };

const ask = async (out: object, stop = 'end_turn', input: Partial<Heard['data']> = {}) => {
  const sent: Record<string, unknown>[] = [];
  const client = new Anthropic({
    apiKey: 'not-a-real-key', maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push(JSON.parse(init?.body as string));
      return Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text: JSON.stringify({ ...empty, ...out }) }], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
    },
  });
  return { reply: await answerWithClaude(client, { ...heard, ...input }, team), sent };
};

describe('Claude as a helper', () => {
  it('books a free time and nothing else', async () => {
    const { reply, sent } = await ask({ book: free[0].start });
    expect(reply).toMatchObject({ text: 'Done!', by: 'claude-opus-5-6', book: { start: free[0].start, title: 'A hedge' }, memory: { booked: 'tomorrow at 9 AM', offered: undefined } });
    expect(sent[0]).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', output_config: { effort: 'low' } });
    expect(JSON.stringify(sent[0].system)).toContain('Never give a price');
    await expect(ask({ book: '2026-06-03T10:00:00.000Z' })).rejects.toThrow('not free');
  });
  it('may not make up a price, but may use an approved one', async () => {
    await expect(ask({ text: 'That is about $300.' })).rejects.toThrow('a price');
    expect((await ask({ text: 'They start at $25.', answer_id: 'a1' })).reply.answerId).toBe('a1');
    await expect(ask({ answer_id: 'a9' })).rejects.toThrow('does not exist');
  });
  it('writes an email with a name and a signature', async () => {
    const { reply } = await ask({ text: 'We are happy to help.', learned: { ...empty.learned, name: 'Alice Moreno' } }, 'end_turn', { channel: 'EMAIL' });
    expect(reply.text).toBe('Hi Alice,\n\nWe are happy to help.\n\nYour AI helper');
  });
  it('does not use an answer that is not complete', async () => {
    await expect(ask({}, 'refusal')).rejects.toThrow('refusal');
    await expect(ask({ text: ' ' })).rejects.toThrow('no text');
  });
});
