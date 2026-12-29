// Runs inside the gateway container of a throwaway copy of the whole app.
// It takes the way a browser takes: through the front end.
const site = 'http://web:3300';
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};
const json = { 'content-type': 'application/json', origin: site };

for (let i = 0; i < 60 && !(await fetch(`${site}/api/auth/state`).then((r) => r.ok, () => false)); i++) await new Promise((done) => setTimeout(done, 1000));
must((await (await fetch(`${site}/`)).text()).includes('Every cut costs something'), 'the front page opens');
must((await fetch(`${site}/login`)).ok, 'the sign-in page opens');
must((await fetch(`${site}/api/home`)).status === 401, 'nobody reads anything without a sign-in');
const login = await fetch(`${site}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@kerf.test', password: process.env.DEMO_PASSWORD }) });
must(login.ok, 'the sample admin signs in');
const cookie = login.headers.getSetCookie()[0].split(';')[0];
const get = async (path) => {
  const r = await fetch(`${site}/api/${path}`, { headers: { cookie } });
  must(r.ok, `/api/${path} answers`);
  return r.json();
};
const send = async (path, body = {}) => {
  const r = await fetch(`${site}/api/${path}`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify(body) });
  const text = await r.text();
  must(r.ok, `POST /api/${path.replace(/[0-9a-f-]{36}/, ':id')}${r.ok ? '' : `: ${text}`}`);
  return JSON.parse(text);
};
const { services } = await get('services');
must(services.length === 5 && services.every((s) => s.ok), 'the gateway reaches all five services over gRPC');
must((await get('home')).missing.length === 0 && (await get('analytics?days=30')).missing.length === 0, 'no service is missing on the first pages');
must(Object.keys((await get('openapi.json')).paths).length > 60, 'Swagger describes the API');

const pages = ['', '/production', '/production/schedule', '/production/floor', '/production/maintenance', '/inventory', '/inventory/lots', '/inventory/movements', '/purchasing', '/purchasing/suppliers', '/quality', '/quality/reports', '/sales', '/sales/quotes', '/sales/customers', '/sales/prices', '/finance', '/finance/payments', '/finance/job-costs', '/analytics', '/agents', '/agents/history', '/agents/rules', '/settings/account', '/settings/people', '/settings/company', '/settings/roles', '/settings/activity', '/settings/services'];
const opened = await Promise.all(pages.map(async (page) => ({ page, status: (await fetch(`${site}/app${page}`, { headers: { cookie } })).status })));
const closed = opened.filter((p) => p.status !== 200).map((p) => `/app${p.page} (${p.status})`);
must(closed.length === 0, closed.length ? `these pages open: ${closed.join(', ')}` : `all ${pages.length} pages of the menu open`);

// One order across the services: sales asks production, production asks supply.
const { customers } = await get('customers');
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const quote = await send('quotes', { customerId: customers[0].id, validUntil: day(14), wanted: day(40), note: '', lines: [{ sku: 'KF-1010', qty: 5, price: 8700 }] });
await send(`quotes/${quote.id}/move`, { action: 'SEND' });
const won = await send(`quotes/${quote.id}/move`, { action: 'WIN' });
await send(`orders/${won.orderId}/plan`);
const order = await get(`orders/${won.orderId}`);
must(order.status === 'MAKING' && order.lines.every((l) => l.workOrder), 'a won quote becomes an order with work orders');

const live = await fetch(`${site}/api/live`, { headers: { cookie } });
const first = await live.body.getReader().read();
must(live.ok && first.value.length > 0, 'the live line opens');
process.exit(0);
