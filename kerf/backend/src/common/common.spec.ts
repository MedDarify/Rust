import { Metadata, status as Code } from '@grpc/grpc-js';
import { describe, expect, it } from 'vitest';
import { messageSchemas } from '../gateway/docs.js';
import { progress, withSpares } from '../sales/orders.service.js';
import { call, fromMetadata, inCall, isRoutine, nobody, toMetadata } from './context.js';
import { backoff } from './outbox.js';
import { channelOptions } from './peers.js';
import { clash, httpStatus, isCallError, isDown, wrong } from './problem.js';

process.env.INTERNAL_TOKEN = 'for-tests';

describe('who is asking', () => {
  it('travels in the metadata, also with letters beyond ASCII', () => {
    const who = { requestId: 'r1', userId: 'u1', actor: 'Željka Łuć 李', role: 'BUYER', agent: 'BUYER' };
    expect(fromMetadata(toMetadata(who))).toEqual(who);
  });
  it('is nobody without the token', () => {
    const m = toMetadata(nobody());
    m.set('x-kerf-token', 'guess');
    expect(fromMetadata(m)).toBeUndefined();
    expect(fromMetadata(new Metadata())).toBeUndefined();
  });
  it('knows the work of the app itself from a person and from a sign-in', () => {
    const person = { requestId: 'r1', userId: 'u1', actor: 'Kerf', role: 'BUYER' };
    expect([nobody(), nobody(''), nobody('Gateway'), person].map((c) => isRoutine(toMetadata(c)))).toEqual([true, false, false, false]);
  });
  it('stays with the work it started', async () => {
    const names = await Promise.all(['Ann', 'Bo'].map((n) => inCall(nobody(n), async () => {
      await new Promise((r) => setTimeout(r, 5));
      return call().actor;
    })));
    expect(names).toEqual(['Ann', 'Bo']);
    expect(call().actor).toBe('Kerf');
  });
});

describe('errors', () => {
  it('keep their meaning over HTTP', () => {
    expect([Code.INVALID_ARGUMENT, Code.NOT_FOUND, Code.FAILED_PRECONDITION, Code.UNAUTHENTICATED, Code.UNAVAILABLE, Code.INTERNAL].map(httpStatus)).toEqual([422, 404, 409, 401, 503, 500]);
    expect(wrong('No.', 'qty').getError()).toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'No.' });
  });
  it('tell "no" apart from "no answer"', () => {
    expect(isDown({ code: Code.UNAVAILABLE, details: '' })).toBe(true);
    expect(isDown({ code: Code.FAILED_PRECONDITION, details: 'Not enough' })).toBe(false);
    expect(isCallError(clash('Local'))).toBe(false);
  });
});

it('only calls that are safe to repeat are tried again', () => {
  const { methodConfig } = JSON.parse(channelOptions('supply')['grpc.service_config']) as { methodConfig: { name: { method: string }[]; retryPolicy?: object; timeout: string }[] };
  const safe = methodConfig.find((m) => m.retryPolicy)?.name.map((n) => n.method) ?? [];
  const once = methodConfig.find((m) => !m.retryPolicy)?.name.map((n) => n.method) ?? [];
  expect(safe).toEqual(expect.arrayContaining(['ListItems', 'Reserve', 'Issue', 'Ship', 'Unship']));
  expect(once).toEqual(expect.arrayContaining(['AdjustStock', 'ReceivePurchaseOrder', 'CreatePurchaseOrder']));
  expect(methodConfig.every((m) => m.timeout === '5s')).toBe(true);
});

it('a message that fails waits longer each time', () => {
  expect([1, 2, 3, 20].map(backoff)).toEqual([2000, 4000, 8000, 300_000]);
});

it('an order is ready when all its work is', () => {
  expect(progress([null, null])).toBe('OPEN');
  expect(progress(['PLANNED', null])).toBe('MAKING');
  expect(progress(['DONE', 'RUNNING'])).toBe('MAKING');
  expect(progress(['DONE', 'DONE'])).toBe('READY');
  expect([1, 20, 21, 100].map(withSpares)).toEqual([2, 21, 23, 105]);
});

it('the documentation follows the contracts', () => {
  const s = messageSchemas();
  expect(s['production.WorkOrderDetail'].properties?.operations).toEqual({ type: 'array', items: { $ref: '#/components/schemas/production.Operation' } });
  expect(s['supply.Item'].properties?.level.description).toBe('OK, LOW or OUT');
  expect(s['supply.Item'].required).not.toContain('daysLeft');
});
