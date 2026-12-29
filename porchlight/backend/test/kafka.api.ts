import { Client } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Browser, type Server, start } from './server.js';

/** An empty installation, and what happens when a part of it fails. */
let server: Server;
let owner: Browser;
beforeAll(async () => {
  server = await start({ sample: false });
  owner = server.browser();
});
afterAll(() => server?.stop());

const input = { shop: 'North Bikes', timezone: 'Europe/Paris', name: 'Robin Vale', email: 'robin@north.test', password: 'a-long-password', phone: '', about: 'We repair bikes.' };
it('is set up once', async () => {
  expect((await owner.get('/auth/state')).body).toEqual({ ready: false, shop: null, sample: false });
  expect((await owner.post('/auth/setup', { ...input, timezone: 'Mars/Base' })).body.field).toBe('timezone');
  expect((await owner.post('/auth/setup', input)).status).toBe(201);
  expect((await server.browser().post('/auth/setup', input)).status).toBe(409);
  expect((await owner.get('/me')).body).toMatchObject({ user: { role: 'OWNER' }, shop: { name: 'North Bikes', owner: 'Robin', paused: false } });
});

it('tells the helpers about a new shop', async () => {
  expect(await (await server.customer()).say('Hello')).toBe('Hi, I am the AI helper of North Bikes. How can I help?');
  await owner.post('/answers', { question: 'Do you repair e-bikes?', text: 'Yes, all brands.' });
  await server.until(async () => (await (await server.customer()).say('Do you repair e-bikes?')).includes('Yes, all brands.'), 'the new answer');
});

it('loses nothing while the helpers are away', async () => {
  await server.end('helpers', 'SIGKILL');
  const c = await server.customer();
  await server.browser().post(`/visitor/talks/${c.token}/lines`, { text: 'Do you repair e-bikes?' });
  // A second line while the first one still waits.
  await server.browser().post(`/visitor/talks/${c.token}/lines`, { text: 'Mine is red.' });
  expect(await c.now()).toMatchObject({ typing: true });
  server.launch('helpers');
  const talk = await server.until(async () => { const t = await c.now(); return !t.typing && t.lines.length === 4 && t; }, 'the answers after the start', 40);
  expect(talk.lines.map((l) => l.who)).toEqual(['PERSON', 'PERSON', 'HELPER', 'HELPER']);
  expect(talk.lines[2].text).toContain('Yes, all brands.');
}, 60_000);

it('handles a message once, also when Kafka brings it twice', async () => {
  const c = await server.customer();
  await c.say('Hello');
  const reply = (await server.read('helper.replies')).at(-1);
  await server.produce('helper.replies', reply.data.conversationId, reply);
  await server.produce('helper.replies', reply.data.conversationId, reply);
  expect(await c.say('Do you repair e-bikes?')).toContain('Yes, all brands.');
  expect((await c.now()).lines).toHaveLength(4);
});

it('counts an event once', async () => {
  const event = { id: 'same-event', type: 'talk.started', at: new Date().toISOString(), data: { conversationId: 'x', personId: null, channel: 'PHONE', closed: false, day: '2020-05-01', hour: 9 } };
  for (let i = 0; i < 3; i++) await server.produce('desk.events', 'x', event);
  const results = await server.until(async () => { const { body } = await owner.get('/results?from=2020-05-01&to=2020-05-02'); return body.now?.calls && body; }, 'the count');
  expect(results.now).toMatchObject({ talks: 1, calls: 1 });
  expect(results.hours[9]).toBe(1);
});

it('puts a broken message aside and goes on', async () => {
  const c = await server.customer();
  // A line for the helpers that makes no sense. It fails three times.
  await server.produce('inbox.messages', 'broken', { id: 'broken-1', type: 'heard', at: new Date().toISOString(), data: { conversationId: '7e6f1f0a-0000-4000-8000-000000000000', channel: 'CHAT' } });
  expect(await c.say('Do you repair e-bikes?')).toContain('Yes, all brands.');
  const [dead] = await server.until(async () => { const list = await server.read('dead.letters'); return list.length > 0 && list; }, 'the dead letter');
  expect(dead).toMatchObject({ type: 'dead', data: { group: 'helpers', message: { id: 'broken-1' } } });
  await server.until(async () => (await owner.get('/notices')).body.some((n: { title: string }) => n.title === 'A message could not be handled'), 'the notice');
});

it('writes the change and its message together', async () => {
  const db = new Client({ connectionString: server.database });
  await db.connect();
  const { rows } = await db.query('SELECT count(*)::int AS open FROM outbox WHERE sent_at IS NULL');
  expect(rows[0].open).toBe(0);
  await db.end();
});

it('counts the results of another service, or says that it is away', async () => {
  await server.end('results');
  const { status, body } = await owner.get('/results?from=2020-05-01&to=2020-05-02');
  expect(status).toBe(503);
  expect(body.message).toContain('results service does not answer');
}, 30_000);
