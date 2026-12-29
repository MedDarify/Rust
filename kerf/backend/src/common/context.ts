import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Metadata } from '@grpc/grpc-js';

/** Who a request is for. It travels with every gRPC call, so all services know it. */
export type Call = { requestId: string; userId: string; actor: string; role: string; agent?: string };

const store = new AsyncLocalStorage<Call>();
export const nobody = (actor = 'Kerf'): Call => ({ requestId: randomUUID(), userId: '', actor, role: '' });
export const inCall = <T>(call: Call, work: () => T): T => store.run(call, work);
/** The current call. Work that no person asked for, such as a timer, runs as "Kerf". */
export const call = (): Call => store.getStore() ?? nobody();

const TOKEN = 'x-kerf-token';
const secret = () => {
  const token = process.env.INTERNAL_TOKEN;
  if (!token) throw new Error('INTERNAL_TOKEN is missing. See .env.example.');
  return token;
};

export function toMetadata(c: Call): Metadata {
  const m = new Metadata();
  m.set(TOKEN, secret());
  m.set('x-request-id', c.requestId);
  m.set('x-user-id', c.userId);
  // Header values are ASCII only, and names are not.
  m.set('x-actor', encodeURIComponent(c.actor));
  m.set('x-role', c.role);
  if (c.agent) m.set('x-agent', c.agent);
  return m;
}

/** Work the app does by itself, such as the round of the agents. A sign-in has no person yet either, but also no name. */
export const isRoutine = (m: Metadata) => m.get('x-actor')[0] === 'Kerf' && !m.get('x-user-id')[0];

/** Undefined when the caller isn't one of our own services. */
export function fromMetadata(m: Metadata): Call | undefined {
  const read = (key: string) => String(m.get(key)[0] ?? '');
  if (read(TOKEN) !== secret()) return undefined;
  return { requestId: read('x-request-id') || randomUUID(), userId: read('x-user-id'), actor: decodeURIComponent(read('x-actor')) || 'Kerf', role: read('x-role'), agent: read('x-agent') || undefined };
}
