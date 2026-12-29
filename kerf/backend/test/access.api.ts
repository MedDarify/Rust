import { connect } from 'node:http2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { credentials, loadPackageDefinition, Metadata } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { loader, protoOf } from '../src/common/services.js';
import { type Browser, type Cluster, PASSWORD, start, until } from './cluster.js';

let kerf: Cluster;
const as: Record<string, Browser> = {};
beforeAll(async () => {
  kerf = await start({ sample: true });
  for (const who of ['admin', 'planner', 'operator', 'buyer', 'quality', 'sales', 'finance']) as[who] = await kerf.as(who);
});
afterAll(() => kerf?.stop());

describe('roles', () => {
  it('see their own pages and no others', async () => {
    const pages = ['/work-orders', '/floor', '/items', '/purchase-orders', '/ncrs', '/orders', '/invoices', '/analytics', '/agents', '/people'];
    const open: Record<string, string> = { admin: '1111111111', planner: '1111110110', operator: '1110100000', buyer: '1111100110', quality: '1110100110', sales: '1110011110', finance: '1011011110' };
    for (const [who, expected] of Object.entries(open)) {
      const got = await Promise.all(pages.map(async (p) => ((await as[who].get(p)).status === 200 ? '1' : '0')));
      expect(got.join(''), who).toBe(expected);
    }
  });
  it('need a sign-in for everything but the front door', async () => {
    const nobody = kerf.browser();
    expect((await nobody.get('/auth/state')).body).toMatchObject({ needed: false, sample: true });
    expect((await nobody.get('/health')).status).toBe(200);
    for (const p of ['/home', '/floor', '/live', '/activity', '/services', '/roles']) expect((await nobody.get(p)).status, p).toBe(401);
  });
  it('read the history only of pages they may open', async () => {
    expect((await as.operator.get('/activity')).status).toBe(403);
    expect((await as.operator.get('/activity?target=invoices/1')).status).toBe(403);
    expect((await as.operator.get('/activity?target=work-orders/1')).status).toBe(200);
  });
  it('approve only what they could do by hand', async () => {
    const { suggestions } = (await as.admin.post('/agents/look')).body as { suggestions: { id: string; agent: string }[] };
    const buy = suggestions.find((s) => s.agent === 'BUYER');
    const ticket = suggestions.find((s) => s.agent === 'MAINTENANCE');
    expect((await as.quality.post(`/agents/suggestions/${buy?.id}/decide`, { approve: true })).status).toBe(403);
    const done = await Promise.all([1, 2].map(() => as.buyer.post(`/agents/suggestions/${buy?.id}/decide`, { approve: true })));
    expect(done.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
    const number = done.find((r) => r.status === 200)?.body.note;
    expect(number).toMatch(/^PO-\d+$/);
    expect((await as.buyer.get(`/purchase-orders?q=${number}`)).body.orders).toHaveLength(1);
    expect((await as.planner.post(`/agents/suggestions/${ticket?.id}/decide`, { approve: false, reason: 'Is planned already' })).body).toMatchObject({ status: 'REJECTED', decidedBy: 'Mateo Rivas' });
    const again = (await as.admin.post('/agents/look')).body.suggestions as { id: string; agent: string }[];
    expect(again.some((s) => s.agent === 'MAINTENANCE'), 'a "no" is respected').toBe(false);
    const log = await until(async () => (await as.admin.get(`/activity?q=${number}`)).body.events.find((e: { action: string }) => e.action === `Sent ${number}`));
    expect(log).toMatchObject({ actor: 'Priya Raman', agent: 'BUYER', service: 'supply' });
  });
  it('let one agent act alone within its limit', async () => {
    expect((await as.planner.put('/agents/QUALITY', { enabled: true, automatic: true, limit: 0 })).status).toBe(403);
    expect((await as.admin.put('/agents/QUALITY', { enabled: true, automatic: true, limit: 0 })).body).toMatchObject({ automatic: true });
    await as.admin.put('/agents/BUYER', { enabled: false, automatic: false, limit: 0 });
    const { suggestions } = (await as.admin.post('/agents/look')).body;
    expect(suggestions.some((s: { agent: string }) => s.agent === 'BUYER')).toBe(false);
  });
});

describe('the services themselves', () => {
  it('refuse a call without the token of the house', async () => {
    const pkg = loadPackageDefinition(loadSync(protoOf('identity'), loader)) as never as { kerf: { identity: { Identity: new (url: string, c: unknown) => { listUsers: (q: object, m: Metadata, done: (e: { code: number } | null) => void) => void; close: () => void } } } };
    const client = new pkg.kerf.identity.Identity(`127.0.0.1:${kerf.ports.identity}`, credentials.createInsecure());
    const code = await new Promise<number | undefined>((resolve) => client.listUsers({}, new Metadata(), (e) => resolve(e?.code)));
    client.close();
    expect(code).toBe(16);
  });
  it('speak HTTP/2 and answer health checks', async () => {
    const { body } = await as.admin.get('/services');
    expect(body.services.map((s: { ok: boolean }) => s.ok)).toEqual([true, true, true, true, true]);
    const session = connect(`http://127.0.0.1:${kerf.ports.supply}`);
    await new Promise((resolve, reject) => session.once('connect', resolve).once('error', reject));
    session.close();
  });
  it('describe the whole API', async () => {
    const { body } = await kerf.browser().get('/openapi.json');
    expect(Object.keys(body.paths).length).toBeGreaterThan(70);
    expect(body.components.schemas['supply.Item'].properties.onHand).toMatchObject({ type: 'number' });
    expect(body.paths['/api/work-orders'].post.requestBody.content['application/json'].schema.required).toContain('sku');
  });
});

describe('people', () => {
  it('join with an invitation that works once', async () => {
    const made = await as.admin.post('/invites', { email: 'new@kerf.test', role: 'OPERATOR' });
    expect(made.status).toBe(201);
    const guest = kerf.browser();
    expect((await guest.get(`/auth/invite/${made.body.token}`)).body).toMatchObject({ email: 'new@kerf.test' });
    expect((await guest.post(`/auth/invite/${made.body.token}`, { name: 'New Person', password: 'a-long-password' })).status).toBe(201);
    expect((await guest.get('/auth/me')).body.user).toMatchObject({ role: 'OPERATOR' });
    expect((await kerf.browser().post(`/auth/invite/${made.body.token}`, { name: 'Again', password: 'a-long-password' })).status).toBe(404);
    const { users } = (await as.admin.get('/people')).body as { users: { id: string; email: string }[] };
    await as.admin.patch(`/people/${users.find((u) => u.email === 'new@kerf.test')?.id}`, { active: false });
    expect((await guest.get('/auth/me')).status, 'locked out at once').toBe(401);
    const me = users.find((u) => u.email === 'admin@kerf.test');
    expect((await as.admin.patch(`/people/${me?.id}`, { role: 'SALES' })).body.message).toContain('Someone has to be the admin');
  });
  it('are stopped after guessing passwords', async () => {
    const guess = kerf.browser();
    const tries = [];
    for (let i = 0; i < 9; i++) tries.push((await guess.post('/auth/login', { email: 'finance@kerf.test', password: `wrong-${i}` })).status);
    expect(tries).toEqual([...Array(8).fill(401), 429]);
    expect((await guess.post('/auth/login', { email: 'finance@kerf.test', password: PASSWORD })).status).toBe(429);
  });
  it('get told which field is wrong', async () => {
    expect((await as.admin.post('/work-orders', { sku: 'KF-1010', qty: 0, due: '2030-01-01' })).body).toEqual({ message: 'Use 1 or more.', field: 'qty' });
    expect((await as.admin.post('/work-orders', { sku: 'NOPE', qty: 1, due: '2030-01-01' })).status).toBe(404);
    expect((await as.admin.get('/work-orders/not-an-id')).status).toBe(404);
  });
});
