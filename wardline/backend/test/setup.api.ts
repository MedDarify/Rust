import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Browser, type Server, start } from './server.js';

/** An empty network, from the first page to the second person. */
let server: Server;
let owner: Browser;
beforeAll(async () => {
  server = await start({ demo: false });
  owner = server.browser();
});
afterAll(() => server?.stop());

it('asks for a set up once', async () => {
  expect((await owner.get('/auth/state')).body).toMatchObject({ ready: false });
  const input = { network: 'North Care', timezone: 'Europe/Paris', location: 'North Hospital', name: 'Robin Vale', email: 'robin@north.test', password: 'a-long-password' };
  expect((await owner.post('/auth/setup', { ...input, timezone: 'Mars/Base' })).body.field).toBe('timezone');
  expect((await owner.post('/auth/setup', { ...input, password: 'short' })).status).toBe(422);
  expect((await owner.post('/auth/setup', input)).status).toBe(201);
  expect((await owner.get('/auth/me')).body).toMatchObject({ user: { role: 'ADMIN' }, network: { name: 'North Care', demo: false } });
  expect((await server.browser().post('/auth/setup', { ...input, email: 'other@north.test' })).status).toBe(409);
});

it('invites a colleague with a link that works once', async () => {
  const made = await owner.post('/invites', { email: 'kim@north.test', role: 'NURSE' });
  expect(made.status).toBe(201);
  const token = JSON.stringify(made.body).match(/invite\/([\w-]+)/)?.[1] ?? made.body.token;
  const kim = server.browser();
  expect((await kim.get(`/auth/invite/${token}`)).body.email).toBe('kim@north.test');
  expect((await kim.post(`/auth/invite/${token}`, { name: 'Kim Dahl', password: 'another-password' })).status).toBe(201);
  expect((await kim.get('/auth/me')).body.user).toMatchObject({ name: 'Kim Dahl', role: 'NURSE' });
  expect((await server.browser().get(`/auth/invite/${token}`)).status).toBeGreaterThanOrEqual(400);
});

it('keeps the last administrator', async () => {
  const { people } = (await owner.get('/users')).body;
  const me = people.find((p: { role: string }) => p.role === 'ADMIN');
  expect((await owner.patch(`/users/${me.id}`, { role: 'NURSE' })).status).toBe(409);
  expect((await owner.patch(`/users/${me.id}`, { active: false })).status).toBe(409);
});

it('signs a person out when their account is closed', async () => {
  const kim = server.browser();
  expect((await kim.post('/auth/login', { email: 'kim@north.test', password: 'another-password' })).status).toBe(200);
  const { people } = (await owner.get('/users')).body;
  await owner.patch(`/users/${people.find((p: { email: string }) => p.email === 'kim@north.test').id}`, { active: false });
  expect((await kim.get('/auth/me')).status).toBe(401);
  expect((await kim.post('/auth/login', { email: 'kim@north.test', password: 'another-password' })).status).toBe(401);
});

it('starts a hospital: ward, doctor, patient, visit and bed', async () => {
  const { body: dep } = await owner.post('/departments', { name: 'Cardiology' });
  const lists = (await owner.get('/lists')).body;
  const locationId = lists.locations[0].id;
  const departmentId = dep?.id ?? lists.departments[0].id;
  expect((await owner.post('/units', { name: 'Heart ward', code: 'hw', locationId, departmentId, beds: 3, nurseRatio: 6 })).status).toBe(201);
  const [ward] = (await owner.get('/beds')).body;
  expect(ward.beds.map((b: { label: string }) => b.label)).toEqual(['HW-01', 'HW-02', 'HW-03']);
  expect((await owner.post('/staff', { name: 'Dr Lee Marsh', kind: 'DOCTOR', title: 'Cardiologist', departmentId, locationId, workDays: [0, 1, 2, 3, 4, 5, 6], startMinute: 480, endMinute: 960 })).status).toBe(201);
  const { doctors, payers } = (await owner.get('/lists')).body;
  const added = await owner.post('/patients', { name: 'Ari Stone', birthDate: '1980-05-04', sex: 'OTHER', phone: '+33 1 00 00 00 00', email: 'ari@example.com', address: '1 Quay', language: 'French', payer: payers[0], memberId: 'M1', allergies: ['Latex'], doctorId: doctors[0].id });
  expect(added.status).toBe(201);
  // A change of one field leaves the others alone.
  await owner.patch(`/patients/${added.body.id}`, { language: 'English' });
  expect((await owner.get(`/patients/${added.body.id}`)).body.patient.allergies).toEqual(['Latex']);
  expect((await owner.post(`/beds/${ward.beds[0].id}/admit`, { patientId: added.body.id, reason: 'Observation', days: 2 })).status).toBe(201);
  expect((await owner.post(`/beds/${ward.beds[1].id}/admit`, { patientId: added.body.id, reason: 'Observation', days: 2 })).status).toBe(409);
  expect((await owner.get('/overview')).body.beds).toMatchObject({ total: 3, taken: 1 });
  expect((await owner.get('/reports?days=30')).status).toBe(200);
});
