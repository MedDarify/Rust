import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Piece } from '../src/views.js';
import { type Browser, type Server, start } from './server.js';

/** The sample studio, used by four people. */
let server: Server;
let mira: Browser;
let ada: Browser;
let sam: Browser;
beforeAll(async () => {
  server = await start({ sample: true });
  [mira, ada, sam] = await Promise.all(['mira', 'ada', 'sam'].map(server.as));
});
afterAll(() => server?.stop());

const end = (pieces: Piece[]) => {
  const last = pieces.at(-1);
  if (last?.type !== 'end') throw new Error(`The answer did not end: ${JSON.stringify(last)}`);
  return last.message;
};
const until = async <T>(get: () => Promise<T>, ok: (value: T) => boolean): Promise<T> => {
  for (let i = 0; i < 100; i++) {
    const value = await get();
    if (ok(value)) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('It took too long.');
};
const fileId = async (name: string) => (await mira.get(`/files?q=${encodeURIComponent(name)}`)).body.files[0].id as string;

describe('chats', () => {
  it('needs a session for everything but the open pages', async () => {
    const stranger = server.browser();
    for (const path of ['/me', '/chats', '/files', '/usage', '/documents', '/agents', '/mail']) expect((await stranger.get(path)).status).toBe(401);
    expect((await stranger.get('/auth/state')).body).toEqual({ ready: true, workspace: 'Northlight Studio', sample: true });
  });

  it('answers from a table, piece by piece, and goes on with it', async () => {
    const first = await mira.ask('/chats', { text: 'Which regions missed their target last quarter?', fileIds: [await fileId('sales-by-region')] });
    expect(first.type).toContain('text/event-stream');
    expect(first.pieces[0]).toMatchObject({ type: 'start', question: { files: [{ name: 'sales-by-region.csv' }] } });
    expect(first.pieces.filter((p) => p.type === 'text').length).toBeGreaterThan(5);
    const answer = end(first.pieces);
    expect(answer.text).toContain('South');
    expect(answer).toMatchObject({ credits: 1, model: 'gloam-local', parts: { sources: [{ name: 'sales-by-region.csv' }], blocks: [{ type: 'chart' }] } });
    const { chatId } = first.pieces[0] as { chatId: string };
    const second = end((await mira.ask(`/chats/${chatId}/messages`, { text: 'and by product?' })).pieces);
    expect(second.parts.blocks[0]).toMatchObject({ type: 'chart' });
    const chat = (await mira.get(`/chats/${chatId}`)).body;
    expect(chat.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    // Asking again replaces the last answer.
    end((await mira.ask(`/chats/${chatId}/again`, {})).pieces);
    expect((await mira.get(`/chats/${chatId}`)).body.messages).toHaveLength(4);
  });

  it('keeps what was written when a person stops the answer', async () => {
    const stop = new AbortController();
    const res = await mira.raw('/chats', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'What can you do? Help me' }), signal: stop.signal });
    const reader = res.body!.getReader();
    const start1 = JSON.parse(new TextDecoder().decode((await reader.read()).value).split('\n\n')[0].slice(6)) as { chatId: string };
    await reader.read();
    stop.abort();
    const chat = await until(async () => (await mira.get(`/chats/${start1.chatId}`)).body, (c) => c.messages.length === 2);
    expect(chat.messages[1].state).toBe('STOPPED');
  });

  it('is private until it is shared', async () => {
    const [chat] = (await mira.get('/chats')).body;
    expect((await ada.get(`/chats/${chat.id}`)).status).toBe(404);
    expect((await ada.del(`/chats/${chat.id}`)).status).toBe(404);
    const { token } = (await mira.post(`/chats/${chat.id}/share`, { on: true })).body;
    const open = (await server.browser().get(`/shared/${token}`)).body;
    expect(open).toMatchObject({ owner: 'Mira Castell', workspace: 'Northlight Studio' });
    expect(open.messages[1].credits).toBe(0);
    await mira.post(`/chats/${chat.id}/share`, { on: false });
    expect((await server.browser().get(`/shared/${token}`)).status).toBe(404);
  });

  it('remembers only when asked', async () => {
    end((await sam.ask('/chats', { text: 'Remember that the workshop closes at 16:00 on Friday' })).pieces);
    expect((await sam.get('/me/memories')).body).toMatchObject([{ text: 'The workshop closes at 16:00 on Friday.' }]);
    await sam.del('/me/memories');
    expect((await sam.get('/me/memories')).body).toEqual([]);
  });

  it('can be found, rated, renamed and saved as a file', async () => {
    const list = (await mira.get('/chats?q=broken')).body;
    expect(list[0].title).toBe('Broken Halo for a birthday');
    const chat = (await mira.get(`/chats/${list[0].id}`)).body;
    expect((await mira.post(`/messages/${chat.messages[1].id}/feedback`, { feedback: 1 })).status).toBe(200);
    expect((await ada.post(`/messages/${chat.messages[1].id}/feedback`, { feedback: 1 })).status).toBe(404);
    await mira.patch(`/chats/${chat.id}`, { title: 'Broken lamps' });
    expect(await (await mira.raw(`/chats/${chat.id}/export`)).text()).toMatch(/^# Broken lamps\n\n\*\*Mira Castell\*\*/);
    expect((await mira.get('/search?q=broken')).body.map((h: { kind: string }) => h.kind)).toEqual(expect.arrayContaining(['chat', 'file', 'mail']));
  });
});

describe('library', () => {
  it('reads what is uploaded and serves nothing that can run', async () => {
    const { status, body } = await ada.upload([['größen.csv', 'name,units\nHalo,5\nTide,7'], ['page.html', '<script>alert(1)</script>'], ['../../evil.svg', '<svg onload="alert(1)"/>']]);
    expect(status).toBe(201);
    expect(body.map((f: { name: string; kind: string; note: string }) => [f.name, f.kind, f.note])).toEqual([['größen.csv', 'SHEET', '2 rows, 2 columns'], ['page.html', 'CODE', '1 line'], ['evil.svg', 'OTHER', 'Stored, but Gloam cannot read it']]);
    const raw = await ada.raw(`/files/${body[1].id}/raw`);
    expect(raw.headers.get('content-type')).toBe('application/octet-stream');
    expect(raw.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(raw.headers.get('content-security-policy')).toContain('sandbox');
    expect((await ada.get(`/files/${body[0].id}/table`)).body).toMatchObject({ total: 2, columns: [{ type: 'text' }, { type: 'number' }] });
    expect(end((await ada.ask('/chats', { text: 'total units', fileIds: [body[0].id] })).pieces).text).toContain('**12**');
    expect((await sam.post('/files/delete', { ids: [body[0].id] })).status).toBe(403);
    expect((await ada.post('/files/delete', { ids: body.map((f: { id: string }) => f.id) })).status).toBe(200);
  });
  it('says no to an empty file and one that is too big', async () => {
    expect((await ada.upload([['empty.txt', '']])).status).toBe(422);
    expect((await ada.upload([['big.txt', 'x'.repeat(10 * 1024 * 1024 + 1)]])).status).toBe(413);
  });
  it('protects a table that an agent reads', async () => {
    const no = await mira.post('/files/delete', { ids: [await fileId('sales-by-region')] });
    expect(no.status).toBe(409);
    expect(no.body.message).toContain('reads sales-by-region.csv');
  });
  it('draws, changes and keeps pictures', async () => {
    const drawn = (await ada.post('/pictures', { prompt: 'blue flowers at night', seed: 7 })).body;
    expect(drawn).toHaveLength(4);
    const darker = (await ada.post('/pictures/change', { recipe: drawn[0], wish: 'darker' })).body;
    expect(darker.light).toBeLessThan(drawn[0].light);
    expect((await ada.post('/pictures/change', { recipe: drawn[0], wish: 'xyz' })).body.field).toBe('wish');
    expect((await ada.post('/pictures/keep', { recipe: darker })).body).toMatchObject({ name: 'Blue flowers at night.png', kind: 'IMAGE', recipe: { seed: darker.seed } });
  });
});

describe('documents and projects', () => {
  it('does not let two people overwrite each other', async () => {
    const { id } = (await ada.post('/documents', { title: 'Letter' })).body;
    const doc = (await mira.get(`/documents/${id}`)).body;
    const blocks = [doc.blocks[0], { id: 'x', type: 'text', text: 'We really want to do this in order to win.' }];
    expect((await mira.patch(`/documents/${id}`, { version: 1, blocks })).body).toEqual({ version: 2 });
    expect((await ada.patch(`/documents/${id}`, { version: 1, title: 'Mine' })).status).toBe(409);
    const idea = (await ada.post(`/documents/${id}/suggest`, { wish: 'make it plainer' })).body;
    expect(idea.changes).toEqual([{ id: 'x', before: blocks[1].text, after: 'We want to do this to win.' }]);
    // A proposal changes nothing by itself.
    expect((await ada.get(`/documents/${id}`)).body.version).toBe(2);
    expect((await ada.get(`/documents/${id}/versions`)).body.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    expect((await ada.post(`/documents/${id}/restore`, { version: 1 })).body).toEqual({ version: 3 });
    expect((await sam.del(`/documents/${id}`)).status).toBe(403);
    expect((await ada.del(`/documents/${id}`)).status).toBe(200);
  });
  it('keeps the files when a project goes', async () => {
    const { id } = (await ada.post('/projects', { name: 'Fair' })).body;
    const [file] = (await ada.upload([['fair.md', '# Fair\n\nThe fair opens in May.']], { projectId: id })).body;
    expect((await mira.get(`/projects/${id}`)).body).toMatchObject({ files: 1, fileList: [{ name: 'fair.md' }], hue: 30 });
    await ada.patch(`/projects/${id}`, { about: 'Our booth' });
    expect((await ada.get(`/projects/${id}`)).body).toMatchObject({ name: 'Fair', about: 'Our booth' });
    await ada.del(`/projects/${id}`);
    expect((await ada.get(`/files/${file.id}`)).body.project).toBeNull();
  });
});

describe('agents', () => {
  it('asks before it sends, and sends what the person wrote', async () => {
    const [ask, ...others] = (await mira.get('/approvals')).body;
    expect(others.length).toBeGreaterThan(1);
    const yes = await mira.post(`/approvals/${ask.id}`, { yes: true, body: 'My own words.' });
    expect(yes.body.left).toBe(others.length);
    expect((await ada.post(`/approvals/${ask.id}`, { yes: true })).status).toBe(409);
    const sent = (await mira.get('/mail?box=SENT')).body.mails[0];
    expect(sent).toMatchObject({ address: ask.to, body: 'My own words.', by: 'Mira Castell' });
    for (const o of others) await mira.post(`/approvals/${o.id}`, { yes: false });
    expect((await mira.get(`/runs/${ask.runId}`)).body).toMatchObject({ state: 'DONE', waiting: 0 });
    // It does not ask again about letters somebody said no to.
    const [inbox] = (await mira.get('/agents')).body.agents;
    const { id } = (await mira.post(`/agents/${inbox.id}/run`)).body;
    const run = await until(async () => (await mira.get(`/runs/${id}`)).body, (r) => r.state !== 'RUNNING');
    expect(run).toMatchObject({ state: 'DONE', approvals: [] });
  });
  it('tidies the library only after a yes', async () => {
    const tidy = (await sam.get('/agents')).body.agents.find((a: { kind: string }) => a.kind === 'TIDY');
    const { id } = (await sam.post(`/agents/${tidy.id}/run`)).body;
    const run = await until(async () => (await sam.get(`/runs/${id}`)).body, (r) => r.state !== 'RUNNING');
    expect(run.approvals.map((a: { kind: string; title: string; subject: string }) => [a.kind, a.title, a.subject])).toEqual(expect.arrayContaining([['DELETE_FILE', 'Delete Copy of returns-policy (1).md', 'Copy of returns-policy (1).md'], ['RENAME_FILE', 'Rename final FINAL notes (2).md', 'shop-visit-south.md']]));
    for (const a of run.approvals) expect((await sam.post(`/approvals/${a.id}`, { yes: true })).status).toBe(200);
    expect((await sam.get('/files?q=shop-visit')).body.total).toBe(1);
    expect((await sam.get('/files?q=Copy%20of')).body.total).toBe(0);
  });
  it('writes a report from the table', async () => {
    const report = (await mira.get('/agents')).body.agents.find((a: { kind: string }) => a.kind === 'REPORT');
    const { id } = (await mira.post(`/agents/${report.id}/run`)).body;
    const run = await until(async () => (await mira.get(`/runs/${id}`)).body, (r) => r.state !== 'RUNNING');
    expect(run).toMatchObject({ state: 'DONE', list: [{ state: 'DONE' }, { state: 'DONE' }, { state: 'DONE' }, { state: 'DONE' }] });
    const doc = (await mira.get(`/documents/${run.doc.id}`)).body;
    expect(doc.blocks.some((b: { text: string }) => /Find out why South is \d+% under target/.test(b.text))).toBe(true);
  });
  it('can be made, paused and deleted by its owner', async () => {
    const schedule = { every: 'DAY', at: '09:00', weekday: 1 };
    expect((await ada.post('/agents', { kind: 'WATCH', name: 'Watch', schedule })).body.field).toBe('fileId');
    const { id } = (await ada.post('/agents', { kind: 'ASK', name: 'Prices', instructions: 'What is the average price by product?', schedule })).body;
    expect((await ada.get(`/agents/${id}`)).body.nextRunAt).toMatch(/T09:00:00/);
    expect((await sam.patch(`/agents/${id}`, { active: false })).status).toBe(403);
    await ada.patch(`/agents/${id}`, { active: false });
    expect((await ada.get(`/agents/${id}`)).body).toMatchObject({ active: false, nextRunAt: null });
    expect((await ada.del(`/agents/${id}`)).status).toBe(200);
  });
});

describe('the rest', () => {
  it('answers a letter once', async () => {
    const letter = (await sam.get('/mail?q=thank')).body.mails.find((m: { by: string | null }) => !m.by);
    expect((await sam.get(`/mail/${letter.id}/draft`)).body.subject).toMatch(/^Re: /);
    expect((await sam.post(`/mail/${letter.id}/answer`, { subject: 'Re: hi', body: 'Hello' })).status).toBe(200);
    expect((await ada.post(`/mail/${letter.id}/answer`, { subject: 'Re: hi', body: 'Hello' })).status).toBe(409);
  });
  it('counts credits by day, and shows people only to admins', async () => {
    const { body } = await mira.get('/usage?days=30');
    expect(body.days).toHaveLength(30);
    expect(body.days.reduce((n: number, d: Record<string, number>) => n + d.CHAT + d.AGENT + d.DOC + d.IMAGE + d.VOICE, 0)).toBe(body.total);
    expect(body.people.length).toBe(4);
    expect((await ada.get('/usage?days=30')).body.people).toMatchObject([{ name: 'Ada Moreau' }]);
    expect(await (await mira.raw('/usage/export?days=7')).text()).toMatch(/^day,chat,agent,doc,image,voice\n/);
  });
  it('documents every route', async () => {
    const { body } = await server.browser().get('/openapi.json');
    expect(Object.keys(body.paths).length).toBeGreaterThan(50);
    expect(body.paths['/api/chats'].post.requestBody.content['application/json'].schema.required).toEqual(['text']);
  });
});
