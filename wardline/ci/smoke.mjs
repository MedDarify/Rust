// Runs inside the backend container of a throwaway copy of the whole app.
// It takes the way a browser takes: through the front end.
const site = 'http://frontend:3000';
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};
const post = (path, body) => fetch(site + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: site }, body: JSON.stringify(body) });

must((await fetch(`${site}/`)).ok, 'the front page opens');
must((await (await fetch(`${site}/login`)).text()).includes('Wardline'), 'the sign-in page opens');
must((await fetch(`${site}/api/overview`)).status === 401, 'nobody reads anything without a sign-in');
const login = await post('/api/auth/login', { email: 'demo@wardline.test', password: process.env.DEMO_PASSWORD });
must(login.ok, 'the sample admin signs in');
const cookie = login.headers.getSetCookie()[0].split(';')[0];
for (const path of ['overview', 'patients', 'lists', 'claims/summary', 'agents']) must((await fetch(`${site}/api/${path}`, { headers: { cookie } })).ok, `/api/${path} answers`);
