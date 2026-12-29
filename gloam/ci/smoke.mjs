// Runs inside the web container of a throwaway copy of the whole app.
// It takes the way a browser takes: through the front end.
const site = process.env.SITE ?? 'http://frontend:3000';
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};
const json = { 'content-type': 'application/json', origin: site };

must((await (await fetch(`${site}/`)).text()).includes('Asks before it sends'), 'the front page opens');
must((await fetch(`${site}/login`)).ok, 'the sign-in page opens');
must((await fetch(`${site}/api/chats`)).status === 401, 'nobody reads anything without a sign-in');
must(Object.keys((await fetch(`${site}/api/openapi.json`).then((r) => r.json())).paths).length > 40, 'Swagger describes the API');

const signIn = async (who) => {
  const r = await fetch(`${site}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ email: `${who}@gloam.test`, password: process.env.SAMPLE_PASSWORD }) });
  must(r.ok, `${who} signs in${r.ok ? '' : ` (${r.status})`}`);
  return r.headers.getSetCookie()[0].split(';')[0];
};
const cookie = await signIn('mira');
const get = async (path) => {
  const r = await fetch(`${site}/api/${path}`, { headers: { cookie } });
  must(r.ok, `GET /api/${path}`);
  return r.json();
};

const [agents, documents, projects, chats] = [await get('agents'), await get('documents'), await get('projects'), await get('chats')];
const first = (list) => (Array.isArray(list) ? list : Object.values(list).find(Array.isArray))[0].id;
const pages = ['', '/welcome', '/chats', `/chats/${first(chats)}`, '/studio', '/voice', '/library', '/documents', `/documents/${first(documents)}`, '/projects', `/projects/${first(projects)}`, '/agents', '/agents/new', `/agents/${first(agents)}`, '/mail', '/usage', '/settings', '/settings/look', '/settings/answers', '/settings/memory', '/settings/people', '/settings/workspace', '/settings/log'];
const opened = await Promise.all(pages.map(async (page) => ({ page, status: (await fetch(`${site}/app${page}`, { headers: { cookie } })).status })));
const closed = opened.filter((p) => p.status !== 200).map((p) => `/app${p.page} (${p.status})`);
must(closed.length === 0, closed.length ? `these pages open: ${closed.join(', ')}` : `all ${pages.length} pages open`);

// A question about a table. The answer has to arrive in pieces, not in one lump at the end.
const { files } = await get('files?q=sales-by-region');
const stop = new AbortController();
const ask = (path, body, signal) => fetch(`${site}/api/${path}`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify(body), signal });
const answer = await ask('chats', { text: 'Which regions missed their target last quarter?', fileIds: [files[0].id] });
must(answer.ok, 'a question is taken');
let text = '';
let parts = 0;
const read = new TextDecoder();
for await (const part of answer.body) {
  parts++;
  text += read.decode(part, { stream: true });
}
const pieces = text.split('\n\n').filter(Boolean).map((l) => JSON.parse(l.slice(6)));
must(parts > 4, `the answer arrives in pieces (${parts})`);
must(pieces.at(-1).type === 'end' && pieces.at(-1).message.text.includes('South'), 'the answer is right: South');
must(pieces.some((p) => p.type === 'block' && p.block.type === 'chart'), 'it comes with a chart');

// Closing the connection stops the answer, also through the front end.
const long = await ask('chats', { text: 'What can you do? Help me' }, stop.signal);
const reader = long.body.getReader();
const { chatId } = JSON.parse(read.decode((await reader.read()).value).split('\n\n')[0].slice(6));
await reader.read();
stop.abort();
let state;
for (let i = 0; i < 50 && !state; i++) {
  await new Promise((done) => setTimeout(done, 200));
  state = (await fetch(`${site}/api/chats/${chatId}`, { headers: { cookie } }).then((r) => r.json())).messages[1]?.state;
}
must(state === 'STOPPED', `a stopped answer stops (${state})`);

const ada = await signIn('ada');
must((await fetch(`${site}/api/chats/${chatId}`, { headers: { cookie: ada } })).status === 404, 'a chat is private');
must((await fetch(`${site}/api/invites`, { method: 'POST', headers: { ...json, cookie: ada }, body: JSON.stringify({ email: 'x@gloam.test', role: 'MEMBER' }) })).status === 403, 'a member cannot invite people');
process.exit(0);
