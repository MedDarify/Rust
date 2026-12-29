import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { Client } from 'pg';
import type { Piece } from '../src/views.js';

export const PASSWORD = 'lamp-for-tests';

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const address = s.address();
      s.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });

type Json = any; // oxlint-disable-line typescript/no-explicit-any -- the tests check the shape
export type Answer = { status: number; body: Json };

/** Starts the built server on a new database. stop() removes both. */
export async function start(options: { sample: boolean; env?: Record<string, string> }) {
  const admin = process.env.DATABASE_URL;
  if (!admin) throw new Error('Set DATABASE_URL to a PostgreSQL server where the tests may create databases.');
  const name = `gloam_test_${randomBytes(4).toString('hex')}`;
  const run = async (sql: string) => {
    const db = new Client({ connectionString: admin });
    await db.connect();
    await db.query(sql).finally(() => db.end());
  };
  await run(`CREATE DATABASE ${name}`);
  const url = new URL(admin);
  url.pathname = `/${name}`;
  const port = await freePort();
  const child = spawn('node', ['dist/main.js'], {
    env: { PATH: process.env.PATH, DATABASE_URL: url.href, PORT: String(port), AGENT_TICK_SECONDS: '0', WORKSPACE_TIMEZONE: 'UTC', SAMPLE_PASSWORD: options.sample ? PASSWORD : '', ...options.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const closed = new Promise((resolve) => child.once('exit', resolve));
  const base = `http://127.0.0.1:${port}/api`;
  const stop = async () => {
    child.kill();
    await closed;
    await run(`DROP DATABASE ${name} WITH (FORCE)`);
  };
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
    if (i > 200 || child.exitCode !== null) {
      await stop();
      throw new Error(`The server did not start.\n${output.slice(-3000)}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }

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
    const send = async (path: string, body: FormData | string, type?: string) => fetch(base + path, { method: 'POST', headers: { cookie, ...(type && { 'content-type': type }) }, body });
    /** Asks a question and reads the answer to its end. */
    const ask = async (path: string, body: unknown): Promise<{ status: number; type: string; pieces: Piece[] }> => {
      const res = await send(path, JSON.stringify(body), 'application/json');
      const text = await res.text();
      const type = res.headers.get('content-type') ?? '';
      return { status: res.status, type, pieces: type.startsWith('text/event-stream') ? text.split('\n\n').filter(Boolean).map((line) => JSON.parse(line.replace(/^data: /, ''))) : [] };
    };
    const upload = async (files: [string, string | Uint8Array][], fields: Record<string, string> = {}): Promise<Answer> => {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) form.append(key, value);
      for (const [name, data] of files) form.append('files', new Blob([data as BlobPart]), name);
      const res = await send('/files', form);
      return { status: res.status, body: await res.json() };
    };
    const raw = (path: string, init: RequestInit = {}) => fetch(base + path, { ...init, headers: { cookie, ...init.headers } });
    return { ask, upload, raw, get: (path: string) => call('GET', path), post: (path: string, body: unknown = {}) => call('POST', path, body), patch: (path: string, body: unknown) => call('PATCH', path, body), del: (path: string) => call('DELETE', path) };
  };
  const as = async (who: string) => {
    const b = browser();
    const { status } = await b.post('/auth/login', { email: `${who}@gloam.test`, password: PASSWORD });
    if (status !== 200) throw new Error(`Could not sign in as ${who}: ${status}`);
    return b;
  };
  return { browser, as, stop };
}
export type Server = Awaited<ReturnType<typeof start>>;
export type Browser = ReturnType<Server['browser']>;
