import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Cluster, start } from './cluster.js';

let kerf: Cluster;
beforeAll(async () => {
  kerf = await start({ sample: false });
});
afterAll(() => kerf?.stop());

it('starts empty and lets the first person in once', async () => {
  const first = kerf.browser();
  expect((await first.get('/auth/state')).body).toMatchObject({ needed: true, sample: false, people: [] });
  const input = { company: 'My shop', city: 'Rabat', name: 'First Person', email: 'first@kerf.test', password: 'a-long-password' };
  expect((await first.post('/auth/setup', { ...input, password: 'short' })).body).toMatchObject({ field: 'password' });
  expect((await first.post('/auth/setup', input)).status).toBe(201);
  expect((await kerf.browser().post('/auth/setup', input)).status).toBe(409);
  expect((await first.get('/auth/me')).body).toMatchObject({ user: { role: 'ADMIN' }, company: { name: 'My shop' } });
  const home = await first.get('/home');
  expect(home.body).toMatchObject({ missing: [], production: { openOrders: 0, centers: 12 }, sales: { openOrders: 0 } });
  expect((await first.get('/analytics?days=90')).status).toBe(200);
  expect((await first.post('/agents/look')).body.suggestions).toEqual([]);

  // Buy, receive, and the shelf fills up.
  const { items } = (await first.get('/items?q=AL-6061')).body;
  const bought = await first.post('/purchase-orders', { supplierId: items[0].supplierId, lines: [{ itemId: items[0].id, qty: 100 }], send: true });
  expect(bought.body).toMatchObject({ number: 'PO-1001', status: 'SENT', total: 540_00 });
  const [line] = bought.body.lines;
  expect((await first.post(`/purchase-orders/${bought.body.id}/receive`, { lines: [{ lineId: line.id, qty: 101 }] })).status).toBe(422);
  expect((await first.post(`/purchase-orders/${bought.body.id}/receive`, { lines: [{ lineId: line.id, qty: 40 }] })).body.status).toBe('PARTIAL');
  expect((await first.post(`/purchase-orders/${bought.body.id}/receive`, { lines: [{ lineId: line.id, qty: 60 }] })).body.status).toBe('RECEIVED');
  const detail = (await first.get(`/items/${items[0].id}`)).body;
  expect(detail.item.onHand).toBe(100);
  expect(detail.lots).toHaveLength(2);
  const held = await first.post(`/lots/${detail.lots[0].id}/status`, { status: 'HOLD', reason: 'Check the papers' });
  expect(held.body.status).toBe('HOLD');
  expect((await first.post(`/items/${items[0].id}/count`, { counted: 10, reason: 'Counted' })).status).toBe(409);
  expect((await first.post(`/items/${items[0].id}/count`, { counted: 95, reason: 'Counted' })).body).toMatchObject({ onHand: 95, held: detail.lots[0].qty });
});
