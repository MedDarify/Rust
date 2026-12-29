import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Browser, type Server, start } from './server.js';

/** The sample shop with all four services: a customer writes, Kafka carries it, a helper answers. */
let server: Server;
let nora: Browser;
beforeAll(async () => {
  server = await start({ sample: true });
  nora = await server.as('nora');
});
afterAll(() => server?.stop());

it('has a shop full of life', async () => {
  const { body } = await nora.get('/home');
  expect(body.needs.length).toBeGreaterThan(3);
  expect(body.answers.length).toBeGreaterThan(1);
  expect(body.week).toHaveLength(7);
  expect((await nora.get('/team')).body.map((h: { id: string }) => h.id)).toEqual(['phone', 'chat', 'email', 'finder', 'visitors', 'reminders']);
});

it('books a visit in a chat', async () => {
  const c = await server.customer();
  expect(await c.say("Hello, I'd like a stone patio behind the house")).toContain('How big is it');
  expect(await c.say('About 4 by 6 meters, before June')).toContain('Which one suits you?');
  expect(await c.say('The first one please')).toContain('you are booked for');
  await c.say('Robin Vale');
  expect(await c.say('robin.vale@example.com')).toContain('See you');
  const { people } = (await nora.get('/people?q=Robin Vale')).body;
  expect(people).toHaveLength(1);
  const robin = (await nora.get(`/people/${people[0].id}`)).body;
  expect(robin).toMatchObject({ kind: 'CUSTOMER', email: 'robin.vale@example.com', want: 'a stone patio behind the house', facts: [{ label: 'Size', value: '4 by 6 meters' }, { label: 'Date', value: 'June' }] });
  expect(robin.visits).toMatchObject([{ title: 'A stone patio behind the house', by: 'HELPER', state: 'BOOKED' }]);
  expect(robin.talks[0]).toMatchObject({ outcome: 'BOOKED', channel: 'CHAT' });
  // The results service heard of it over Kafka.
  const today = (await nora.get('/home')).body.today;
  const { body: before } = await nora.get(`/results?from=${today}&to=${today}`);
  expect(before.now.visits).toBeGreaterThan(0);
});

it('never gives one hour to two people', async () => {
  const [a, b] = [await server.customer(), await server.customer()];
  await Promise.all([a, b].map((c) => c.say('Can someone come and have a look at my garden?')));
  const [x, y] = await Promise.all([a, b].map((c) => c.say('The first one')));
  const texts = [x, y].sort();
  expect(texts[0]).toContain('Done, you are booked');
  expect(texts[1]).toContain('that time was taken a moment ago');
});

it('answers only with what the owner said yes to, and learns', async () => {
  const c = await server.customer();
  expect(await c.say('Do you also move beehives?')).toContain('I will check with Nora');
  await c.say('Kim Dahl');
  await c.say('(561) 555-7788');
  const { waiting } = (await nora.get('/answers')).body;
  const asked = waiting.find((a: { question: string }) => a.question === 'Do you also move beehives?');
  expect(asked).toMatchObject({ askers: [{ name: 'Website visitor' }] });
  // Without a text there is nothing to say yes to.
  expect((await nora.patch(`/answers/${asked.id}`, { state: 'APPROVED' })).body.field).toBe('text');
  const { body } = await nora.patch(`/answers/${asked.id}`, { text: 'No, but the beekeepers in Ashford do.', state: 'APPROVED', tell: true });
  expect(body.told).toBe(1);
  // The person who asked gets the answer from the courier…
  await server.until(async () => (await nora.get('/talks?channel=TEXT&q=beekeepers')).body.talks.length === 1 || (await nora.get('/people?q=Kim Dahl')).body.people[0]?.waitingSince === null, 'the answer for Kim');
  // …and the next one gets it at once.
  const d = await server.customer();
  await server.until(async () => (await (await server.customer()).say('Do you move beehives?')).includes('beekeepers'), 'the new answer');
  expect(await d.say('Hi, do you also move beehives?')).toContain('the beekeepers in Ashford do');
});

it('never gives a price, and calls a person', async () => {
  const c = await server.customer('PHONE', '(561) 555-4321');
  // Whoever picks up the phone says hello, and does not say it twice.
  expect((await c.now()).lines).toMatchObject([{ who: 'HELPER', text: expect.stringContaining('AI helper of Fernhill Gardens. What can we do for you?') }]);
  const text = await c.say('How much is a new hedge?');
  expect(text).toContain('Nora gives all the prices personally');
  expect(text).not.toContain('AI helper');
  expect(text).not.toMatch(/\$\d/);
  await c.say("It's Lou Winter");
  const { people } = (await nora.get('/people?q=Lou Winter')).body;
  expect(people[0]).toMatchObject({ phone: '(561) 555-4321', step: 'Call Lou with a price', waitingSince: expect.any(String) });
  await nora.patch(`/people/${people[0].id}`, { waiting: false });
  expect((await nora.get(`/people/${people[0].id}`)).body).toMatchObject({ waitingSince: null, step: '' });
});

it('leaves people alone who ask for it', async () => {
  const c = await server.customer('PHONE', '(561) 555-9911');
  expect(await c.say('Please stop calling me')).toContain('We will not contact you again');
  expect((await c.now()).live).toBe(false);
  const { people } = (await nora.get('/people?show=ALONE&q=9911')).body;
  expect(people).toMatchObject([{ leaveAlone: true, phone: '(561) 555-9911' }]);
  expect((await nora.get('/team/alone')).body.some((p: { phone: string }) => p.phone === '(561) 555-9911')).toBe(true);
});

it('goes quiet when a person of the shop answers', async () => {
  const c = await server.customer();
  await c.say('Hello');
  const { talks } = (await nora.get('/talks?channel=CHAT')).body;
  const id = talks[0].id;
  expect((await nora.post(`/talks/${id}/lines`, { text: 'Hi, this is Nora herself.' })).status).toBe(201);
  const b = server.browser();
  await b.post(`/visitor/talks/${c.token}/lines`, { text: 'Oh, hello Nora! Do you take credit cards?' });
  await new Promise((r) => setTimeout(r, 700));
  const lines = (await c.now()).lines;
  expect(lines.map((l) => l.who)).toEqual(['PERSON', 'HELPER', 'OWNER', 'PERSON']);
  // Given back, the helper answers what is still open.
  await nora.patch(`/talks/${id}/hand`, { taken: false });
  await server.until(async () => (await c.now()).lines.at(-1)?.text.includes('pay by card'), 'the helper to go on');
});

it('stops everybody with one button', async () => {
  await nora.post('/shop/pause');
  const c = await server.customer();
  await server.browser().post(`/visitor/talks/${c.token}/lines`, { text: 'Do you take credit cards?' });
  expect((await c.now()).lines.at(-1)?.text).toContain('The AI helpers have a break right now. Nora will answer you personally.');
  expect((await nora.post('/practice/customers')).status).toBe(409);
  await nora.post('/shop/resume');
  expect(await (await server.customer()).say('Do you take credit cards?')).toContain('pay by card');
});

it('lets the person in the reminder say no', async () => {
  const visit = await server.until(async () => {
    const { body } = await nora.get('/scenes?topic=');
    const booked = body.activity.find((a: { type: string; data: { by: string } }) => a.type === 'visit.booked' && a.data.by === 'HELPER');
    return booked?.data as { link: string; visitId: string };
  }, 'a booked visit');
  const token = visit.link.split('/').at(-1);
  const anyone = server.browser();
  expect((await anyone.get(`/visit-links/${token}`)).body).toMatchObject({ shop: 'Fernhill Gardens', state: 'BOOKED' });
  expect((await anyone.post(`/visit-links/${token}`, { coming: false })).status).toBe(200);
  expect((await anyone.post(`/visit-links/${token}`, { coming: true })).status).toBe(409);
  expect((await anyone.get('/visit-links/wrong')).status).toBe(404);
});

it('sends letters only once, and inside the rules', async () => {
  await nora.patch('/team/rules', { from: 0, to: 1440, maxTries: 3, outreach: 'ASK' });
  const { leads } = (await nora.get('/team/finder')).body;
  const ids = leads.filter((l: { state: string }) => l.state === 'WAITING').map((l: { id: string }) => l.id).slice(0, 2);
  await Promise.all([nora.post('/team/finder/send', { ids }), nora.post('/team/finder/send', { ids })]);
  await server.until(async () => (await nora.get('/team/finder')).body.leads.filter((l: { id: string; state: string }) => ids.includes(l.id) && l.state === 'SENT').length === ids.length, 'the letters');
  const reports = (await server.read('courier.reports')).filter((r) => ids.some((id: string) => r.data.ref === `lead:${id}`));
  expect(reports).toHaveLength(ids.length);
});

it('lets a pretend customer call', async () => {
  const { body } = await nora.post('/practice/customers', { who: 'price' });
  const talk = await server.until(async () => { const t = (await nora.get(`/talks/${body.id}`)).body; return !t.live && t; }, 'the end of the call');
  expect(talk).toMatchObject({ outcome: 'HANDED', person: { name: 'Ruth Calder' }, short: 'Call Ruth with a price.' });
});

it('keeps staff out of the settings, and strangers out of everything', async () => {
  const tom = await server.as('tom');
  expect((await tom.patch('/shop', { plan: 'BUSY' })).status).toBe(403);
  expect((await tom.get('/people')).status).toBe(200);
  for (const path of ['/home', '/people', '/talks', '/team', '/answers', '/scenes', '/results?from=2026-01-01&to=2026-01-02', '/shop/members', '/live']) expect((await server.browser().get(path)).status, path).toBe(401);
  expect((await server.browser().get('/visitor/talks/nothing')).status).toBe(404);
});
