import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { Kafka, logLevel, Partitioners } from 'kafkajs';
import { Client } from 'pg';
import type { TalkView, VisitorTalk } from '../src/views.js';

export const PASSWORD = 'porch-for-tests';
const SERVICES = ['api', 'helpers', 'courier', 'results'] as const;
type Service = (typeof SERVICES)[number];

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const address = s.address();
      s.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Json = any; // oxlint-disable-line typescript/no-explicit-any -- the tests check the shape
export type Answer = { status: number; body: Json };

/**
 * Starts the four built services with a new database and with topics of their own in the same Kafka.
 * stop() removes both, so two test files can run side by side.
 */
export async function start(options: { sample: boolean; env?: Record<string, string>; without?: Service[] }) {
  const admin = process.env.DATABASE_URL;
  if (!admin) throw new Error('Set DATABASE_URL to a PostgreSQL server where the tests may create databases.');
  const brokers = process.env.KAFKA_BROKERS ?? '127.0.0.1:9094';
  const id = randomBytes(4).toString('hex');
  const name = `porchlight_test_${id}`;
  const prefix = `test-${id}.`;
  const run = async (sql: string) => {
    const db = new Client({ connectionString: admin });
    await db.connect();
    await db.query(sql).finally(() => db.end());
  };
  await run(`CREATE DATABASE ${name}`);
  const url = new URL(admin);
  url.pathname = `/${name}`;
  const port = await freePort();
  const kafka = new Kafka({ clientId: 'test', brokers: brokers.split(','), logLevel: logLevel.NOTHING });

  const children = new Map<Service, ChildProcess>();
  let output = '';
  const launch = (service: Service) => {
    const child = spawn('node', ['--disable-warning=TimeoutNegativeWarning', `dist/${service}/main.js`], {
      env: {
        PATH: process.env.PATH, NO_COLOR: '1', DATABASE_URL: url.href, KAFKA_BROKERS: brokers, KAFKA_PREFIX: prefix, PORT: String(port), SHOP_TIMEZONE: 'UTC', SAMPLE_DAYS: '16',
        SAMPLE_PASSWORD: options.sample ? PASSWORD : '', COURIER_TICK_MS: '100', PRACTICE_PAUSE_MS: '50', KAFKA_SESSION_MS: '6000', KAFKA_RETRY_MS: '20', RESULTS_TIMEOUT_MS: '2500', ...options.env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    children.set(service, child);
  };
  const end = async (service: Service, signal: NodeJS.Signals = 'SIGTERM') => {
    const child = children.get(service);
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const closed = new Promise((done) => child.once('exit', done));
    child.kill(signal);
    await closed;
  };
  const base = `http://127.0.0.1:${port}/api`;
  const stop = async () => {
    await Promise.all(SERVICES.map((s) => end(s)));
    const a = kafka.admin();
    await a.connect();
    await a.deleteTopics({ topics: (await a.listTopics()).filter((t) => t.startsWith(prefix)) }).catch(() => undefined);
    await a.disconnect();
    await run(`DROP DATABASE ${name} WITH (FORCE)`);
  };
  launch('api');
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
    if (i > 300 || children.get('api')?.exitCode !== null) {
      await stop();
      throw new Error(`The server did not start.\n${output.slice(-3000)}`);
    }
    await wait(100);
  }
  for (const s of SERVICES) if (s !== 'api' && !options.without?.includes(s)) launch(s);

  /** One browser: it keeps its cookie. */
  const browser = () => {
    let cookie = '';
    const call = async (method: string, path: string, body?: unknown): Promise<Answer> => {
      const res = await fetch(base + path, { method, headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const set = res.headers.getSetCookie()[0];
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    };
    const raw = (path: string, init: RequestInit = {}) => fetch(base + path, { ...init, headers: { cookie, ...init.headers } });
    return { raw, get: (path: string) => call('GET', path), post: (path: string, body: unknown = {}) => call('POST', path, body), patch: (path: string, body: unknown) => call('PATCH', path, body), del: (path: string) => call('DELETE', path) };
  };
  const as = async (who: string) => {
    const b = browser();
    const { status } = await b.post('/auth/login', { email: `${who}@porchlight.test`, password: PASSWORD });
    if (status !== 200) throw new Error(`Could not sign in as ${who}: ${status}`);
    return b;
  };
  /** Puts a message straight into Kafka, as another service would. */
  const produce = async (topic: string, key: string, message: unknown) => {
    const p = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
    await p.connect();
    await p.send({ topic: prefix + topic, messages: [{ key, value: typeof message === 'string' ? message : JSON.stringify(message) }] });
    await p.disconnect();
  };
  /** All messages of a topic. */
  const read = async (topic: string) => {
    const a = kafka.admin();
    await a.connect();
    const ends = new Map((await a.fetchTopicOffsets(prefix + topic)).map((o) => [o.partition, o]));
    await a.disconnect();
    const open = new Set([...ends].filter(([, o]) => Number(o.high) > Number(o.low)).map(([p]) => p));
    const list: Json[] = [];
    const c = kafka.consumer({ groupId: `${prefix}reader-${randomBytes(3).toString('hex')}` });
    await c.connect();
    await c.subscribe({ topic: prefix + topic, fromBeginning: true });
    await new Promise<void>((done) => {
      if (!open.size) return done();
      void c.run({ eachMessage: async ({ partition, message }) => {
        list.push(message.value ? JSON.parse(message.value.toString()) : null);
        if (Number(message.offset) + 1 >= Number(ends.get(partition)?.high)) open.delete(partition);
        if (!open.size) done();
      } });
    });
    await c.disconnect();
    return list;
  };
  /** Asks again until it is true. Messages need a moment. */
  const until = async <T>(look: () => Promise<T | false | null | undefined>, what: string, seconds = 15): Promise<T> => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(60)) {
      const found = await look();
      if (found) return found;
    }
    throw new Error(`Waited ${seconds} seconds for: ${what}\n${output.slice(-1500)}`);
  };
  /** A customer in the chat on the website. say() comes back with the answer. */
  const customer = async (channel: 'CHAT' | 'PHONE' = 'CHAT', phone = '') => {
    const b = browser();
    const { token } = (await b.post('/visitor/talks', { channel, phone })).body as VisitorTalk;
    const now = async () => (await b.get(`/visitor/talks/${token}`)).body as VisitorTalk;
    const say = async (text: string) => {
      const before = (await now()).lines.length;
      const { status } = await b.post(`/visitor/talks/${token}/lines`, { text });
      if (status !== 201) throw new Error(`The line was not taken: ${status}`);
      const t = await until(async () => { const v = await now(); return v.lines.length >= before + 2 && !v.typing && v; }, `an answer to "${text}"`);
      return t.lines[t.lines.length - 1].text;
    };
    return { token, say, now };
  };
  const talk = async (b: ReturnType<typeof browser>, name: string) => {
    const { talks } = (await b.get(`/talks?q=${encodeURIComponent(name)}`)).body;
    return (await b.get(`/talks/${talks[0].id}`)).body as TalkView;
  };
  return { browser, as, stop, launch, end, produce, read, until, customer, talk, database: url.href, output: () => output };
}
export type Server = Awaited<ReturnType<typeof start>>;
export type Browser = ReturnType<Server['browser']>;
