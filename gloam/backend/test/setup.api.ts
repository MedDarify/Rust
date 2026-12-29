import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Browser, type Server, start } from './server.js';

/** An empty installation, from the first page to the second person. */
let server: Server;
let owner: Browser;
beforeAll(async () => {
  server = await start({ sample: false });
  owner = server.browser();
});
afterAll(() => server?.stop());

it('asks for a set up once', async () => {
  expect((await owner.get('/auth/state')).body).toEqual({ ready: false, workspace: null, sample: false });
  const input = { workspace: 'North', timezone: 'Europe/Paris', name: 'Robin Vale', email: 'robin@north.test', password: 'a-long-password' };
  expect((await owner.post('/auth/setup', { ...input, timezone: 'Mars/Base' })).body.field).toBe('timezone');
  expect((await owner.post('/auth/setup', { ...input, password: 'short' })).status).toBe(422);
  expect((await owner.post('/auth/setup', input)).status).toBe(201);
  expect((await owner.get('/me')).body).toMatchObject({ user: { role: 'ADMIN' }, prefs: { welcomed: false, model: '' }, workspace: { name: 'North', plan: 'FREE', sample: false }, credits: { used: 0, limit: 1000 } });
  expect((await server.browser().post('/auth/setup', { ...input, email: 'other@north.test' })).status).toBe(409);
});

it('invites a colleague with a link that works once', async () => {
  const { status, body } = await owner.post('/invites', { email: 'Kim@North.test' });
  expect(status).toBe(201);
  const kim = server.browser();
  expect((await kim.get(`/auth/invite/${body.token}`)).body).toMatchObject({ email: 'kim@north.test', workspace: 'North', invitedBy: 'Robin Vale' });
  expect((await kim.post(`/auth/invite/${body.token}`, { name: 'Kim Dahl', password: 'another-password' })).status).toBe(201);
  expect((await kim.get('/me')).body.user).toMatchObject({ name: 'Kim Dahl', role: 'MEMBER' });
  expect((await server.browser().get(`/auth/invite/${body.token}`)).status).toBe(404);
  // Members cannot do what admins do.
  expect((await kim.post('/invites', { email: 'x@north.test' })).status).toBe(403);
  expect((await kim.patch('/workspace', { plan: 'TEAM' })).status).toBe(403);
  expect((await kim.get('/audit')).status).toBe(403);
});

it('keeps to its limits', async () => {
  expect((await owner.post('/invites', { email: 'three@north.test' })).status).toBe(201);
  expect((await owner.post('/invites', { email: 'four@north.test' })).status).toBe(409);
  expect((await owner.patch('/workspace', { plan: 'PLUS' })).status).toBe(200);
  expect((await owner.post('/invites', { email: 'four@north.test' })).status).toBe(201);
});

it('keeps the last administrator, and signs a person out when their account is closed', async () => {
  const { people } = (await owner.get('/people')).body;
  const id = (role: string) => people.find((p: { role: string }) => p.role === role).id;
  expect((await owner.patch(`/people/${id('ADMIN')}`, { role: 'MEMBER' })).status).toBe(409);
  const kim = server.browser();
  expect((await kim.post('/auth/login', { email: 'kim@north.test', password: 'another-password' })).status).toBe(200);
  await owner.patch(`/people/${id('MEMBER')}`, { active: false });
  expect((await kim.get('/me')).status).toBe(401);
  expect((await kim.post('/auth/login', { email: 'kim@north.test', password: 'another-password' })).status).toBe(401);
});

it('changes one setting and leaves the others', async () => {
  await owner.patch('/me', { tone: 'DIRECT', accent: 'FERN' });
  await owner.patch('/me', { name: 'Robin V' });
  expect((await owner.get('/me')).body).toMatchObject({ user: { name: 'Robin V' }, prefs: { tone: 'DIRECT', accent: 'FERN', length: 'MEDIUM' } });
  expect((await owner.patch('/me', { tone: 'LOUD' })).status).toBe(422);
});

it('answers before there is any file', async () => {
  const { pieces } = await owner.ask('/chats', { text: 'What is our returns policy?' });
  expect(pieces.at(-1)).toMatchObject({ type: 'end', message: { state: 'DONE' } });
  expect((await owner.get('/usage?days=7')).body.total).toBe(1);
  expect((await owner.get('/agents')).body).toMatchObject({ agents: [], numbers: { runs: 0, success: 1 } });
});
