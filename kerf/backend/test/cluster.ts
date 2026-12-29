import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { Client } from 'pg';

export const PASSWORD = 'kerf-for-tests';
const SERVICES = ['identity', 'production', 'supply', 'sales', 'agents'] as const;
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
export const until = async <T>(what: () => Promise<T | false | null | undefined>, seconds = 10): Promise<T> => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
    const got = await what();
    if (got) return got;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Nothing happened in ${seconds} seconds.`);
};

type Json = any; // oxlint-disable-line typescript/no-explicit-any -- the tests check the shape
export type Answer = { status: number; body: Json };

/** Starts the built services on new databases. stop() ends them and removes the databases. */
export async function start(options: { sample: boolean }) {
  const admin = process.env.DATABASE_URL;
  if (!admin) throw new Error('Set DATABASE_URL to a PostgreSQL server where the tests may create databases.');
  const id = randomBytes(4).toString('hex');
  const run = async (...sql: string[]) => {
    const db = new Client({ connectionString: admin });
    await db.connect();
    for (const s of sql) await db.query(s);
    await db.end();
  };
  const base = (name: string) => `kerf_test_${id}_${name}`;
  await run(...SERVICES.map((s) => `CREATE DATABASE ${base(s)}`));
  const ports = Object.fromEntries(await Promise.all([...SERVICES, 'gateway'].map(async (s) => [s, await freePort()]))) as Record<string, number>;
  const shared = {
    PATH: process.env.PATH, NODE_ENV: 'test', INTERNAL_TOKEN: id, COMPANY_TIMEZONE: 'UTC', DEMO_PASSWORD: options.sample ? PASSWORD : '', AGENT_INTERVAL_MINUTES: '0',
    // "npm run coverage" also measures what the services do while they are tested.
    ...(process.env.KERF_COVERAGE && { NODE_V8_COVERAGE: process.env.KERF_COVERAGE }),
    ...Object.fromEntries(SERVICES.map((s) => [`${s.toUpperCase()}_URL`, `127.0.0.1:${ports[s]}`])),
  };
  const running = new Map<string, ChildProcess>();
  const output: string[] = [];
  const launch = (name: string) => {
    const url = new URL(admin);
    url.pathname = `/${base(name)}`;
    const child = spawn('node', [`dist/${name}/main.js`], { env: { ...shared, SERVICE_NAME: name, GRPC_PORT: String(ports[name]), PORT: String(ports.gateway), DATABASE_URL: url.href }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => output.push(`${name}: ${d}`));
    child.stderr.on('data', (d) => output.push(`${name}: ${d}`));
    running.set(name, child);
  };
  const halt = async (name: string) => {
    const child = running.get(name);
    running.delete(name);
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    await gone;
  };
  [...SERVICES, 'gateway'].forEach(launch);
  const api = `http://127.0.0.1:${ports.gateway}/api`;

  /** One browser: it keeps its cookie. */
  const browser = () => {
    let cookie = '';
    const call = async (method: string, path: string, body?: unknown): Promise<Answer> => {
      const res = await fetch(api + path, { method, headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const set = res.headers.getSetCookie()[0];
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    };
    return {
      get: (path: string) => call('GET', path), post: (path: string, body: unknown = {}) => call('POST', path, body), put: (path: string, body: unknown) => call('PUT', path, body), patch: (path: string, body: unknown) => call('PATCH', path, body), del: (path: string) => call('DELETE', path),
      /** Listens to the live stream until `stop`. */
      listen: async (seen: (type: string, data: Json) => void) => {
        const abort = new AbortController();
        const res = await fetch(`${api}/live`, { headers: { cookie }, signal: abort.signal });
        const reader = res.body?.pipeThrough(new TextDecoderStream()).getReader();
        void (async () => {
          let rest = '';
          for (;;) {
            const { value, done } = (await reader?.read()) ?? { done: true };
            if (done) return;
            rest += value;
            const parts = rest.split('\n\n');
            rest = parts.pop() ?? '';
            for (const p of parts) {
              const type = /^event: (.*)$/m.exec(p)?.[1];
              const data = /^data: (.*)$/m.exec(p)?.[1];
              if (type) seen(type, data ? JSON.parse(data) : null);
            }
          }
        })().catch(() => undefined);
        return () => abort.abort();
      },
    };
  };
  const as = async (who: string) => {
    const b = browser();
    const { status, body } = await b.post('/auth/login', { email: `${who}@kerf.test`, password: PASSWORD });
    if (status !== 200) throw new Error(`Could not sign in as ${who}: ${status} ${JSON.stringify(body)}`);
    return b;
  };
  const stop = async () => {
    await Promise.all([...running.keys()].map(halt));
    await run(...SERVICES.map((s) => `DROP DATABASE ${base(s)} WITH (FORCE)`));
  };
  const well = async () => output.filter((o) => /listens on port/.test(o)).length;
  const wanted = 6;
  try {
    await until(async () => (await well()) >= wanted, 40);
  } catch {
    await stop();
    throw new Error(`The services did not start.\n${output.join('').slice(-4000)}`);
  }
  return {
    browser, as, stop, ports, output,
    halt: (name: Service) => halt(name),
    resume: async (name: Service) => {
      const before = await well();
      launch(name);
      await until(async () => (await well()) > before, 20);
    },
  };
}
export type Cluster = Awaited<ReturnType<typeof start>>;
export type Browser = ReturnType<Cluster['browser']>;
