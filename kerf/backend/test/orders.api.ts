import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Browser, type Cluster, start, until } from './cluster.js';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

let kerf: Cluster;
let admin: Browser;
beforeAll(async () => {
  kerf = await start({ sample: true });
  admin = await kerf.as('admin');
});
afterAll(() => kerf?.stop());

async function wonOrder(lines = [{ sku: 'KF-1010', qty: 20, price: 87_00 }]) {
  const { customers } = (await admin.get('/customers')).body;
  const quote = await admin.post('/quotes', { customerId: customers[0].id, validUntil: inDays(10), wanted: inDays(30), note: '', lines });
  expect(quote.status).toBe(201);
  await admin.post(`/quotes/${quote.body.id}/move`, { action: 'SEND' });
  const won = await admin.post(`/quotes/${quote.body.id}/move`, { action: 'WIN' });
  expect(won.body).toMatchObject({ status: 'WON' });
  return won.body.orderId as string;
}
const order = async (id: string) => (await admin.get(`/orders/${id}`)).body;
const work = async (id: string) => (await admin.get(`/work-orders/${id}`)).body;

/** Does every step of a work order. Frees the machine first when another job is on it. */
async function make(id: string) {
  for (const { id: step } of (await work(id)).operations) {
    const op = (await work(id)).operations.find((o: { id: string }) => o.id === step);
    const center = (await admin.get('/floor')).body.centers.find((c: { id: string }) => c.id === op.centerId);
    if (center.state === 'DOWN') await admin.post(`/work-centers/${center.id}/state`, { state: 'IDLE' });
    if (center.job) await admin.post(`/operations/${center.job.operationId}/report`, { good: center.job.qty - center.job.good - center.job.scrap, scrap: 0 });
    const begun = await admin.post(`/operations/${step}/start`);
    expect(begun.body, JSON.stringify(begun.body)).toMatchObject({ status: 'RUNNING' });
    expect((await admin.post(`/operations/${step}/report`, { good: op.qty, scrap: 0, finish: true })).body).toMatchObject({ status: 'DONE' });
  }
}
async function pass(id: string) {
  const final = (await work(id)).inspections.find((i: { kind: string; status: string }) => i.kind === 'FINAL' && i.status === 'PENDING');
  return admin.post(`/inspections/${final.id}/record`, { values: final.measures.map((m: { nominal: number }) => m.nominal) });
}

describe('from a quote to the money', () => {
  it('goes through production, supply and sales', async () => {
    const id = await wonOrder();
    const planned = await admin.post(`/orders/${id}/plan`);
    expect(planned.body).toMatchObject({ status: 'MAKING', lines: [{ workStatus: 'PLANNED' }] });
    const w = planned.body.lines[0].workOrderId;
    expect((await admin.post(`/orders/${id}/plan`)).status, 'a line never gets two work orders').toBe(409);
    expect((await admin.post(`/orders/${id}/ship`)).body.message).toBe('The parts are not finished yet.');

    // Releasing takes the material off the free stock, starting takes it off the shelf.
    const plate = async () => (await admin.get('/items?q=AL-6061-PL')).body.items[0];
    const before = await plate();
    expect((await admin.post(`/work-orders/${w}/move`, { action: 'RELEASE' })).body).toMatchObject({ status: 'RELEASED' });
    const { materials } = await work(w);
    const need = materials.find((m: { sku: string }) => m.sku === 'AL-6061-PL').need;
    expect((await plate()).reserved).toBeCloseTo(before.reserved + need, 3);
    await make(w);
    expect((await plate()).onHand).toBeCloseTo(before.onHand - need, 3);
    expect((await plate()).reserved).toBeCloseTo(before.reserved, 3);

    const stock = async () => (await admin.get('/items?q=KF-1010')).body.items[0].onHand;
    const parts = await stock();
    expect((await pass(w)).body).toMatchObject({ status: 'PASSED' });
    expect((await work(w)).order).toMatchObject({ status: 'DONE', good: 21 });
    expect(await stock()).toBe(parts + 21);

    // Sales hears about it through the outbox, a moment later.
    await until(async () => (await order(id)).status === 'READY');
    const both = await Promise.all([admin.post(`/orders/${id}/ship`), admin.post(`/orders/${id}/ship`)]);
    expect(both.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    expect(await stock(), 'a double click ships once').toBe(parts + 1);

    const { invoiceId } = await order(id);
    const key = randomUUID();
    await Promise.all([1, 2].map(() => admin.post(`/invoices/${invoiceId}/payments`, { amount: 500_00, method: 'CARD', key })));
    expect((await admin.get(`/invoices/${invoiceId}`)).body, 'a double click pays once').toMatchObject({ amount: 1740_00, paid: 500_00, status: 'PARTIAL' });
    expect((await admin.post(`/invoices/${invoiceId}/payments`, { amount: 9999_00, method: 'CARD', key: randomUUID() })).body.message).toBe('Only $1,240 is still open.');
  });

  it('waits when the last inspection fails, and goes on after the decision', async () => {
    const created = await admin.post('/work-orders', { sku: 'KF-3020', qty: 10, due: inDays(20) });
    const w = created.body.id;
    await admin.post(`/work-orders/${w}/move`, { action: 'RELEASE' });
    await make(w);
    const final = (await work(w)).inspections.find((i: { kind: string }) => i.kind === 'FINAL');
    const failed = await admin.post(`/inspections/${final.id}/record`, { values: final.measures.map((m: { nominal: number }) => m.nominal + 9) });
    expect(failed.body.status).toBe('FAILED');
    const now = await work(w);
    expect(now.order.status).toBe('HOLD');
    expect((await admin.post(`/work-orders/${w}/move`, { action: 'RESUME' })).body.message).toContain('quality report');
    await admin.post(`/ncrs/${now.ncrs[0].id}/close`, { disposition: 'REWORK' });
    expect((await pass(w)).status).toBe(200);
    expect((await work(w)).order.status).toBe('DONE');
  });

  it('says what is missing when there is not enough material', async () => {
    const { body } = await admin.post('/work-orders', { sku: 'KF-3010', qty: 5000, due: inDays(60) });
    const refused = await admin.post(`/work-orders/${body.id}/move`, { action: 'RELEASE' });
    expect(refused.status).toBe(409);
    expect(refused.body.message).toMatch(/Not enough material\. .*Steel plate 1018/);
    expect((await work(body.id)).order.status).toBe('PLANNED');
    expect((await admin.post(`/work-orders/${body.id}/move`, { action: 'CANCEL' })).body.status).toBe('CANCELLED');
  });
});

describe('when a service is away', () => {
  it('shows the rest of the front page, changes nothing by half, and catches up later', async () => {
    const id = await wonOrder();
    const w = (await admin.post(`/orders/${id}/plan`)).body.lines[0].workOrderId;
    await kerf.halt('supply');
    const home = await admin.get('/home');
    expect(home.status).toBe(200);
    expect(home.body.missing).toEqual(['supply']);
    expect(home.body.production.openOrders).toBeGreaterThan(0);
    const refused = await admin.post(`/work-orders/${w}/move`, { action: 'RELEASE' });
    expect([503, 504]).toContain(refused.status);
    expect((await admin.get('/services')).body.services.find((s: { name: string }) => s.name === 'supply').ok).toBe(false);
    await kerf.resume('supply');
    const again = await until(async () => {
      const r = await admin.post(`/work-orders/${w}/move`, { action: 'RELEASE' });
      return r.status === 200 && r;
    });
    expect(again.body.status).toBe('RELEASED');
  });

  it('keeps messages for a service until it is back', async () => {
    const id = await wonOrder();
    const w = (await admin.post(`/orders/${id}/plan`)).body.lines[0];
    await kerf.halt('sales');
    expect((await admin.post(`/work-orders/${w.workOrderId}/move`, { action: 'CANCEL', reason: 'test' })).status).toBe(200);
    await kerf.resume('sales');
    const after = await until(async () => {
      const r = await admin.get(`/orders/${id}`);
      return r.status === 200 && r.body.status === 'OPEN' && r.body;
    }, 20);
    expect(after.lines[0].workOrderId ?? null).toBeNull();
  });
});

describe('the live stream', () => {
  it('tells an open browser what happens on the floor', async () => {
    const seen: { kind: string; text: string }[] = [];
    const stop = await admin.listen((type, data) => type === 'floor' && seen.push(data));
    const free = (await admin.get('/floor')).body.centers.find((c: { state: string }) => c.state !== 'DOWN');
    await until(async () => {
      await admin.post(`/work-centers/${free.id}/state`, { state: 'DOWN', reason: 'Tool change' });
      await admin.post(`/work-centers/${free.id}/state`, { state: 'IDLE' });
      return seen.length > 1;
    });
    stop();
    expect(seen.some((e) => e.text === `${free.name} stopped: Tool change`)).toBe(true);
  });
});
