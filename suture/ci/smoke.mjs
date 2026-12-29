// Runs inside the web container of a throwaway copy of the whole app.
// It takes the way a browser takes: through the front end.
const site = process.env.SITE ?? 'http://web:3400';
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};
const json = { 'content-type': 'application/json', origin: site };

for (let i = 0; i < 150 && !(await fetch(`${site}/api/auth/state`).then((r) => r.ok, () => false)); i++) await new Promise((done) => setTimeout(done, 1000));
must((await (await fetch(`${site}/`)).text()).includes('One thread'), 'the front page opens');
must((await fetch(`${site}/login`)).ok, 'the sign-in page opens');
must((await fetch(`${site}/api/home`)).status === 401, 'nobody reads anything without a sign-in');

const signIn = async (who) => {
  const login = await fetch(`${site}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ email: `${who}@suture.test`, password: process.env.DEMO_PASSWORD }) });
  must(login.ok, `${who} signs in`);
  return login.headers.getSetCookie()[0].split(';')[0];
};
const cookie = await signIn('owner');
const get = async (path) => {
  const r = await fetch(`${site}/api/${path}`, { headers: { cookie } });
  must(r.ok, `/api/${path.replace(/[0-9a-f-]{36}/g, ':id')} answers`);
  return r.json();
};
const send = async (path, body = {}) => {
  const r = await fetch(`${site}/api/${path}`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify(body) });
  const text = await r.text();
  must(r.ok, `POST /api/${path.replace(/[0-9a-f-]{36}/, ':id')}${r.ok ? '' : `: ${text}`}`);
  return JSON.parse(text || '{}');
};

// The sample data is written on the first start, and one service waits for the other.
let services = [];
for (let i = 0; i < 90; i++) {
  services = await fetch(`${site}/api/services`, { headers: { cookie } }).then((r) => r.json()).then((s) => s.services, () => []);
  if (services.length === 5 && services.every((s) => s.ok)) break;
  await new Promise((done) => setTimeout(done, 1000));
}
must(services.length === 5 && services.every((s) => s.ok), 'the gateway reaches all five services over gRPC');
must(Object.keys((await get('openapi.json')).paths).length > 80, 'Swagger describes the API');

const pages = ['', '/patients', '/appointments', '/appointments/waitlist', '/appointments/load', '/clinical', '/billing', '/billing/claims', '/billing/appeals', '/billing/payments', '/billing/invoices', '/billing/revenue', '/workforce', '/workforce/shifts', '/workforce/time-off', '/locations', '/intelligence', '/intelligence/ask', '/intelligence/decided', '/intelligence/rules', '/reports', '/reports/written', '/settings/account', '/settings/practice', '/settings/people', '/settings/roles', '/settings/activity', '/settings/services'];
const opened = await Promise.all(pages.map(async (page) => ({ page, status: (await fetch(`${site}/app${page}`, { headers: { cookie } })).status })));
const closed = opened.filter((p) => p.status !== 200).map((p) => `/app${p.page} (${p.status})`);
must(closed.length === 0, closed.length ? `these pages open: ${closed.join(', ')}` : `all ${pages.length} pages of the menu open`);

// One visit across the services: care knows the patient, schedule books it.
const { rows: [patient] } = await get('patients?q=&page=0');
const { clinics } = await get('clinics');
let day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
let free = await get(`appointments/slots?day=${day}&minutes=20&clinic=${clinics[0].id}`);
if (!free.slots.length) free = await get(`appointments/slots?day=${(day = free.nextDay)}&minutes=20&clinic=${clinics[0].id}`);
const { staffId, startsAt } = free.slots[0];
const visit = await send('appointments', { patientId: patient.id, patientName: patient.name, patientPhone: patient.phone, staffId, clinicId: clinics[0].id, startsAt, minutes: 20, kind: 'FOLLOW_UP', reason: 'Smoke test', source: 'PHONE' });
must(visit.status === 'BOOKED', 'a visit is booked');
const twice = await fetch(`${site}/api/appointments`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ patientId: patient.id, patientName: patient.name, staffId, clinicId: clinics[0].id, startsAt, minutes: 20, kind: 'FOLLOW_UP', reason: 'Smoke test', source: 'PHONE' }) });
must(!twice.ok, 'the same time is not given twice');

// Money: approve refused claims, take them back again.
const { ready } = await get('billing/appeals');
if (ready.length) {
  const batch = await send('billing/appeals', { ids: ready.slice(0, 2).map((c) => c.id) });
  must((await send(`billing/batches/${batch.id}/undo`)).status === 'UNDONE', 'approved appeals can be taken back');
}
must((await send('intelligence/ask', { text: 'Which payer pays slowest?', after: '' })).headline.length > 0, 'a question gets an answer');

const desk = await signIn('frontdesk');
must((await fetch(`${site}/api/billing/claims`, { headers: { cookie: desk } })).status === 403, 'the front desk does not see claims');

const live = await fetch(`${site}/api/live`, { headers: { cookie } });
const first = await live.body.getReader().read();
must(live.ok && first.value.length > 0, 'the live line opens');
process.exit(0);
