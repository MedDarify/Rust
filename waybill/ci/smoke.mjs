// Runs inside the web container of a throwaway copy of the whole app.
// It takes the way a browser takes: through the front end.
const site = process.env.SITE ?? 'http://web:3600';
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};
const json = { 'content-type': 'application/json', origin: site };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Ready means: the accounts of the sample company are there too, a moment after the service answers.
for (let i = 0; i < 120 && !(await fetch(`${site}/api/start`).then((r) => r.json()).then((s) => s.ready, () => false)); i++) await wait(1000);
must((await (await fetch(`${site}/`)).text()).includes('The A5 is jammed'), 'the front page opens');
must((await fetch(`${site}/login`)).ok, 'the sign-in page opens');
must((await fetch(`${site}/api/shipments`)).status === 401, 'nobody reads anything without a sign-in');

const signIn = async (who) => {
  const r = await fetch(`${site}/api/session`, { method: 'POST', headers: json, body: JSON.stringify({ email: `${who}@waybill.test`, password: process.env.SAMPLE_PASSWORD }) });
  must(r.ok, `${who} signs in${r.ok ? '' : ` (${r.status})`}`);
  return r.headers.getSetCookie()[0].split(';')[0];
};
const cookie = await signIn('owner');
const get = async (path) => {
  const r = await fetch(`${site}/api/${path}`, { headers: { cookie } });
  must(r.ok, `GET /api/${path}`);
  return r.json();
};
const send = async (path, body = {}) => {
  const r = await fetch(`${site}/api/${path}`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify(body) });
  const text = await r.text();
  must(r.ok, `POST /api/${path}${r.ok ? '' : `: ${text}`}`);
  return JSON.parse(text || '{}');
};

// The sample company is written on the first start, and one service waits for the other.
let services = [];
for (let i = 0; i < 60 && !(services.length === 5 && services.every((s) => s.up)); i++) {
  services = await fetch(`${site}/api/health`, { headers: { cookie } }).then((r) => r.json()).then((h) => h.services, () => []);
  await wait(500);
}
must(services.length === 5 && services.every((s) => s.up), 'the gateway reaches all five services over RabbitMQ');
must(Object.keys((await get('openapi.json')).paths).length > 60, 'Swagger describes the API');
must((await fetch(`${site}/api/docs/index.html`)).ok, 'the Swagger page opens');

const pages = ['', '/inbox', '/agents', '/agents/dispatch', '/agents/log', '/shipments', '/shipments/new', '/tracking', '/dispatch', '/exceptions', '/vehicles', '/vehicles/new', '/drivers', '/drivers/new', '/customers', '/customers/new', '/routes', '/documents', '/analytics', '/settings/account', '/settings/company', '/settings/people', '/settings/agents', '/settings/system'];
const opened = await Promise.all(pages.map(async (page) => ({ page, status: (await fetch(`${site}/app${page}`, { headers: { cookie } })).status })));
const closed = opened.filter((p) => p.status !== 200).map((p) => `/app${p.page} (${p.status})`);
must(closed.length === 0, closed.length ? `these pages open: ${closed.join(', ')}` : `all ${pages.length} pages of the menu open`);

// One load across the services: freight prices it, finds a driver and takes it off again.
const { customers } = await get('customers');
const { sites } = await get(`customers/${customers[0].id}`);
const [from, to] = [sites[0], sites.find((s) => s.city !== sites[0].city)];
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const order = { customerId: customers[0].id, po: 'SMOKE-1', fromSite: from.id, toSite: to.id, day: day(2), pickupFrom: '09:00', pickupTo: '13:00', dropDay: day(3), dropFrom: '08:00', dropTo: '20:00', pallets: 12, kg: 9000, goods: 'Smoke test', cold: false, tempSet: 0, rate: 0, priority: 'NORMAL', instructions: '', paper: '' };
const quote = await send('quote', order);
must(quote.km > 0 && quote.suggested > 0, 'a price comes before the booking');
const load = await send('shipments', { ...order, rate: quote.suggested });
must(load.state === 'OPEN', 'a load is booked');
const { candidates } = await get(`shipments/${load.id}/candidates`);
const driver = candidates.find((c) => c.fits);
must(driver, 'a driver fits');
must((await send(`shipments/${load.id}/driver`, { driverId: driver.driverId })).driverId === driver.driverId, 'the driver has the load');
must((await send(`shipments/${load.id}/state`, { state: 'CANCELLED' })).state === 'CANCELLED', 'a load can be cancelled');

// The activity log is written by one service about the work of another, over the event queue.
let told = false;
for (let i = 0; i < 40 && !told; i++, await wait(500)) {
  const log = await fetch(`${site}/api/log?size=50`, { headers: { cookie } }).then((r) => r.json());
  told = log.entries.some((e) => `${e.text} ${e.about ?? ''}`.includes(load.id));
}
must(told, 'the event of the booking arrives in the activity log');

const viewer = await signIn('viewer');
must((await fetch(`${site}/api/shipments`, { method: 'POST', headers: { ...json, cookie: viewer }, body: JSON.stringify(order) })).status === 403, 'somebody who may only look cannot book');

const live = await fetch(`${site}/api/live`, { headers: { cookie } });
const first = await live.body.getReader().read();
must(live.ok && first.value.length > 0, 'the live line opens');
process.exit(0);
