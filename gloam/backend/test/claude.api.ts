import { createServer, type Server as Http } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Piece } from '../src/views.js';
import { type Browser, type Server, start } from './server.js';

/**
 * Claude itself is not called here. A small server answers in the same format,
 * so the test shows that tools, streaming and errors are handled, not how good an answer is.
 */
type Request = { model: string; messages: { role: string; content: unknown }[]; tools: { name: string }[]; system: string; fallbacks: string; output_config: { effort: string } };
const requests: Request[] = [];
let script: (() => { status?: number; events?: object[] })[] = [];
let http: Http;
let server: Server;
let mira: Browser;

const message = (stop: string, blocks: object[], usage = { input_tokens: 1000, output_tokens: 500 }) => ({
  events: [
    { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } },
    ...blocks.flatMap((b, index) => {
      const { type, text, input, ...rest } = b as { type: string; text?: string; input?: object };
      return [
        { type: 'content_block_start', index, content_block: type === 'text' ? { type, text: '' } : { type, input: {}, ...rest } },
        { type: 'content_block_delta', index, delta: type === 'text' ? { type: 'text_delta', text } : { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
        { type: 'content_block_stop', index },
      ];
    }),
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } },
    { type: 'message_stop' },
  ],
});

beforeAll(async () => {
  http = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      requests.push(JSON.parse(body) as Request);
      const { status = 200, events = [] } = script.shift()?.() ?? { status: 500 };
      if (status !== 200) return void res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'no' } }));
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const e of events) res.write(`event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.end();
    });
  });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  server = await start({ sample: true, env: { ANTHROPIC_API_KEY: 'not-a-real-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${(http.address() as AddressInfo).port}` } });
  mira = await server.as('mira');
});
afterAll(async () => {
  await server?.stop();
  http?.close();
});
const end = (pieces: Piece[]) => (pieces.at(-1) as Extract<Piece, { type: 'end' }>).message;

it('does not call Claude to fill the sample workspace', () => {
  expect(requests).toHaveLength(0);
});

it('lets Claude calculate with the table, and shows the chart', async () => {
  script = [
    () => message('tool_use', [{ type: 'text', text: 'Let me look. ' }, { type: 'tool_use', id: 'toolu_1', name: 'ask_table', input: { file: 'sales-by-region.csv', metric: 'revenue', by: 'region' } }, { type: 'tool_use', id: 'toolu_2', name: 'ask_table', input: { file: 'nothing.csv', metric: null } }]),
    () => message('end_turn', [{ type: 'text', text: 'North leads.' }]),
  ];
  const { pieces } = await mira.ask('/chats', { text: 'Who leads?', model: 'claude-opus-5-6', think: true });
  const answer = end(pieces);
  expect(answer).toMatchObject({ text: 'Let me look. North leads.', state: 'DONE', model: 'claude-opus-5-6', tokens: 3000, credits: 28, parts: { blocks: [{ type: 'chart', rows: [{ key: 'North' }, {}, {}, {}] }], sources: [{ name: 'sales-by-region.csv' }] } });
  const [first, second] = requests;
  expect(first).toMatchObject({ fallbacks: 'default', output_config: { effort: 'high' } });
  expect(first.system).toContain('The financial year starts in January.');
  // The history only grows, and both results come back in one message.
  expect(second.messages.slice(0, 1)).toEqual(first.messages);
  expect(second.messages.at(-1)).toMatchObject({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1' }, { type: 'tool_result', tool_use_id: 'toolu_2', is_error: true }] });
});

it('checks what Claude wants to do before doing it', async () => {
  requests.length = 0;
  script = [() => message('tool_use', [{ type: 'tool_use', id: 'toolu_3', name: 'ask_table', input: { file: 'sales-by-region.csv', metric: 'revenue', agg: 'median' } }]), () => message('end_turn', [{ type: 'text', text: 'Sorry.' }])];
  end((await mira.ask('/chats', { text: 'Median?', model: 'claude-opus-5-6' })).pieces);
  expect(JSON.stringify(requests[1].messages.at(-1))).toContain('INVALID_JSON');
});

it('says what is wrong when the key is wrong, and takes no credits', async () => {
  script = [() => ({ status: 401 })];
  const { pieces } = await mira.ask('/chats', { text: 'Hello?', model: 'claude-sonnet-5-6' });
  expect(pieces.at(-2)).toMatchObject({ type: 'problem', message: expect.stringContaining('ANTHROPIC_API_KEY') });
  expect(end(pieces)).toMatchObject({ state: 'FAILED', credits: 0 });
});

it('explains a refusal', async () => {
  script = [() => message('refusal', [])];
  expect(end((await mira.ask('/chats', { text: 'Hm?', model: 'claude-opus-5-6' })).pieces).text).toContain('did not want to answer');
});
