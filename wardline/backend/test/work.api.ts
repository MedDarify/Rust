import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Browser, PASSWORD, type Server, start } from './server.js';

/** The sample hospital, one desk after the other. */
let server: Server;
let admin: Browser;
let doctor: Browser;
let nurse: Browser;
let desk: Browser;
let billing: Browser;
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  server = await start({ demo: true });
  [admin, doctor, nurse, desk, billing] = await Promise.all(['demo', 'doctor', 'nurse', 'desk', 'billing'].map((who) => server.as(who)));
});
afterAll(() => server?.stop());

describe('access', () => {
  it('lets nobody in without a sign-in', async () => {
    const stranger = server.browser();
    for (const path of ['/patients', '/overview', '/beds', '/claims', '/users', '/search?q=an']) expect((await stranger.get(path)).status).toBe(401);
    expect((await stranger.get('/auth/state')).body).toMatchObject({ ready: true, network: 'Alder Health' });
  });
  it('keeps each role to its own work', async () => {
    expect((await nurse.get('/claims')).status).toBe(403);
    expect((await billing.get('/labs')).status).toBe(403);
    expect((await billing.get('/beds')).status).toBe(403);
    expect((await desk.get('/users')).status).toBe(403);
    expect((await desk.get('/reports')).status).toBe(403);
    expect((await nurse.post('/patients', {})).status).toBe(403);
    expect((await doctor.patch('/network', { name: 'Mine', timezone: 'UTC' })).status).toBe(403);
  });
  it('hides clinical and contact details from people who do not need them', async () => {
    const { id } = (await admin.get('/patients')).body.patients[0];
    const forDoctor = JSON.stringify((await doctor.get(`/patients/${id}`)).body);
    const forBilling = (await billing.get(`/patients/${id}`)).body;
    expect(forDoctor).toContain('"vitals":[');
    expect(forBilling.vitals ?? null).toBeNull();
    expect(forBilling.notes ?? null).toBeNull();
    expect((await billing.post(`/patients/${id}/reveal`, { reason: 'Curious' })).status).toBe(403);
    expect((await desk.post(`/patients/${id}/reveal`, {})).status).toBe(422);
    const shown = await desk.post(`/patients/${id}/reveal`, { reason: 'Call back' });
    expect(shown.body.phone).toMatch(/^\+1 555/);
    expect(forDoctor).not.toContain(shown.body.phone);
    expect((await admin.get('/log?q=Call+back')).body.total).toBe(1);
  });
  it('slows down someone who guesses a password', async () => {
    const b = server.browser();
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await b.post('/auth/login', { email: 'executive@wardline.test', password: `wrong-${i}` })).status;
    expect(last).toBe(429);
    expect((await b.post('/auth/login', { email: 'executive@wardline.test', password: PASSWORD })).status).toBe(429);
  });
});

describe('schedule', () => {
  it('books a free time once', async () => {
    const { doctors, visitKinds } = (await desk.get('/lists')).body;
    const day = inDays(6);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const d = doctors.find((x: { workDays: number[] }) => x.workDays.includes(weekday));
    const kind = visitKinds[0].name;
    const slots = async () => (await desk.get(`/appointments/slots?doctorId=${d.id}&day=${day}&kind=${encodeURIComponent(kind)}`)).body;
    const free = await slots();
    const list = free.slots ?? free;
    expect(list.length).toBeGreaterThan(0);
    const startsAt = list[0].startsAt ?? list[0];
    const [a, b] = (await desk.get('/patients')).body.patients;
    const answers = await Promise.all([a, b].map((p) => desk.post('/appointments', { patientId: p.id, doctorId: d.id, kind, startsAt })));
    expect(answers.map((x) => x.status).sort((x, y) => x - y)).toEqual([201, 409]);
    const after = await slots();
    expect(JSON.stringify(after)).not.toContain(`"${startsAt}"`);
    const { id } = answers.find((x) => x.status === 201)!.body;
    expect((await desk.post(`/appointments/${id}/status`, { status: 'DONE' })).status).toBe(409);
    expect((await desk.post(`/appointments/${id}/status`, { status: 'CONFIRMED' })).status).toBe(200);
    expect((await desk.post(`/appointments/${id}/status`, { status: 'CANCELLED' })).status).toBe(200);
    expect(JSON.stringify(await slots())).toContain(startsAt);
  });
});

describe('beds', () => {
  it('admits, plans and discharges, then cleans the bed', async () => {
    const find = async (id: string) => (await nurse.get('/beds')).body.flatMap((w: { beds: { id: string }[] }) => w.beds).find((b: { id: string }) => b.id === id);
    const bed = (await nurse.get('/beds')).body.flatMap((w: { beds: { status: string }[] }) => w.beds).find((b: { status: string }) => b.status === 'AVAILABLE');
    const inside = new Set((await admin.get('/beds')).body.flatMap((w: { beds: { stay: { patientId: string } | null }[] }) => w.beds.map((b) => b.stay?.patientId)));
    const p = (await nurse.get('/patients')).body.patients.find((x: { id: string }) => !inside.has(x.id));
    expect((await nurse.post(`/beds/${bed.id}/admit`, { patientId: p.id, reason: 'Chest pain', days: 2 })).status).toBe(201);
    const { stay } = await find(bed.id);
    expect(stay.patientId).toBe(p.id);
    expect((await nurse.post(`/beds/${bed.id}/status`, { status: 'CLEANING' })).status).toBe(409);
    expect((await nurse.patch(`/stays/${stay.id}`, { step: 'READY' })).status).toBe(200);
    expect((await nurse.post(`/stays/${stay.id}/discharge`)).status).toBe(200);
    expect((await nurse.post(`/stays/${stay.id}/discharge`)).status).toBe(404);
    expect(await find(bed.id)).toMatchObject({ status: 'CLEANING', stay: null });
    expect((await nurse.post(`/beds/${bed.id}/status`, { status: 'AVAILABLE' })).status).toBe(200);
  });
});

describe('labs', () => {
  it('takes an order from sample to signature', async () => {
    const { doctors, labTests } = (await doctor.get('/lists')).body;
    const p = (await doctor.get('/patients')).body.patients[0];
    const made = await doctor.post('/labs', { patientId: p.id, doctorId: doctors[0].id, test: labTests[0].name, priority: 'URGENT' });
    expect(made.status).toBe(201);
    const { id } = made.body;
    expect((await doctor.post(`/labs/${id}/sign`, {})).status).toBe(409);
    expect((await nurse.post(`/labs/${id}/advance`)).status).toBe(200);
    expect((await nurse.post(`/labs/${id}/advance`)).status).toBe(200);
    expect((await nurse.post(`/labs/${id}/result`, { value: labTests[0].high * 2 })).status).toBe(200);
    const order = (await doctor.get('/labs?show=sign')).body.orders.find((o: { id: string }) => o.id === id);
    expect(order).toMatchObject({ status: 'RESULTED', flag: 'high' });
    expect((await doctor.post(`/labs/${id}/sign`, { comment: 'Repeat tomorrow' })).status).toBe(200);
  });
});

describe('billing', () => {
  it('submits, denies, appeals and collects a claim', async () => {
    const drafts = (await billing.get('/claims?show=draft')).body.claims as { id: string; payer: string; amountCents: number }[];
    const c = drafts.find((d) => d.payer !== 'Self-pay')!;
    expect((await billing.post(`/claims/${c.id}/pay`, { amountCents: 100, method: 'Card' })).status).toBe(409);
    expect((await billing.post('/claims/submit', { ids: [c.id] })).body).toEqual({ submitted: 1 });
    expect((await billing.post(`/claims/${c.id}/deny`, { reason: 'Missing authorization' })).status).toBe(200);
    expect((await billing.post(`/claims/${c.id}/appeal`, { text: 'Please look at this again.' })).status).toBe(200);
    expect((await billing.post(`/claims/${c.id}/pay`, { amountCents: c.amountCents + 1, method: 'Card' })).status).toBe(422);
    expect((await billing.post(`/claims/${c.id}/pay`, { amountCents: 100, method: 'Card' })).status).toBe(200);
    expect((await billing.get(`/claims/${c.id}`)).body.claim.status).toBe('APPEALED');
    expect((await billing.post(`/claims/${c.id}/pay`, { amountCents: c.amountCents - 100, method: 'Check' })).status).toBe(200);
    expect((await billing.get(`/claims/${c.id}`)).body.claim).toMatchObject({ status: 'PAID', paidCents: c.amountCents });
  });
  it('has no denial for a patient who pays alone', async () => {
    const own = (await billing.get('/claims?show=draft&q=Self-pay')).body.claims[0];
    await billing.post('/claims/submit', { ids: [own.id] });
    expect((await billing.post(`/claims/${own.id}/deny`, { reason: 'Missing authorization' })).status).toBe(409);
  });
  it('leaves denials that nobody can appeal out of the work list', async () => {
    const { claims } = (await billing.get('/claims?show=action')).body as { claims: { status: string; appealBy: string | null }[] };
    expect(claims.length).toBeGreaterThan(0);
    expect(claims.filter((x) => x.status === 'DENIED' && Date.parse(x.appealBy!) < Date.now())).toEqual([]);
  });
});

describe('agents', () => {
  const waiting = async (agent: string) => (await admin.get(`/suggestions?show=waiting&agent=${agent}`)).body.suggestions;
  it('suggest, and act only after a person says yes', async () => {
    expect((await admin.post('/agents/run')).status).toBe(200);
    const [s] = await waiting('SCHEDULING');
    const before = (await desk.get('/waitlist')).body.length;
    expect((await doctor.post('/agents/run')).status).toBe(403);
    expect((await billing.post(`/suggestions/${s.id}/approve`)).status).toBe(403);
    // Two people press the button at the same time: one visit.
    const both = await Promise.all([admin.post(`/suggestions/${s.id}/approve`), desk.post(`/suggestions/${s.id}/approve`)]);
    expect(both.map((x) => x.status).sort((x, y) => x - y)).toEqual([200, 409]);
    expect((await desk.get('/waitlist')).body.length).toBe(before - 1);
  });
  it('expire a suggestion when the world moved on', async () => {
    const list = await waiting('SCHEDULING');
    const { action } = (await admin.get(`/suggestions/${list[0].id}`)).body;
    const all = (await desk.get('/waitlist')).body;
    const entry = action ? all.find((w: { id: string }) => w.id === action.waitlistId) : all.find((w: { patient: string }) => list[0].title.includes(w.patient));
    expect((await desk.del(`/waitlist/${entry.id}`)).status).toBeLessThan(300);
    expect((await admin.post(`/suggestions/${list[0].id}/approve`)).status).toBe(409);
    expect((await admin.get(`/suggestions/${list[0].id}`)).body.status).toBe('EXPIRED');
  });
  it('remember why a suggestion was turned down', async () => {
    const [s] = await waiting('REMINDERS');
    expect((await desk.post(`/suggestions/${s.id}/dismiss`, {})).status).toBe(422);
    expect((await desk.post(`/suggestions/${s.id}/dismiss`, { reason: 'We call them today' })).status).toBe(200);
    await admin.post('/agents/run');
    expect((await waiting('REMINDERS')).map((x: { id: string }) => x.id)).not.toContain(s.id);
  });
  it('stay quiet when turned off', async () => {
    expect((await admin.patch('/agents/CLAIMS', { on: false })).status).toBe(200);
    expect((await admin.patch('/agents/CLAIMS', { limit: 9999 })).status).toBe(422);
    const agents = (await admin.get('/agents')).body;
    expect(agents.find((a: { kind: string }) => a.kind === 'CLAIMS').on).toBe(false);
  });
});

it('answers a question with its sources', async () => {
  const { status, body } = await billing.post('/ask', { question: 'Which claims are denied?' });
  expect(status).toBe(200);
  expect(body.sources).toContain('Claims');
  // The same question from a nurse gives no money figures.
  expect(JSON.stringify((await nurse.post('/ask', { question: 'Which claims are denied?' })).body)).not.toContain('$');
});
it('finds people from the search box, within the role', async () => {
  const p = (await admin.get('/patients')).body.patients[3];
  expect((await desk.get(`/search?q=${encodeURIComponent(p.name)}`)).body.patients[0].title).toBe(p.name);
  expect((await nurse.get('/search?q=CLM-4')).body.claims).toEqual([]);
});
