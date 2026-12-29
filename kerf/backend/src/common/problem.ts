import { Metadata, status as Code } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';

function problem(code: number, message: string, field?: string) {
  const metadata = new Metadata();
  // The message goes in "details", which survives the wire. The form field goes beside it.
  if (field) metadata.set('x-field', field);
  return new RpcException({ code, message, metadata });
}

/** Errors a person can do something about, with the gRPC status that fits. */
export const wrong = (message: string, field?: string) => problem(Code.INVALID_ARGUMENT, message, field);
export const clash = (message: string, field?: string) => problem(Code.FAILED_PRECONDITION, message, field);
export const missing = (what: string) => problem(Code.NOT_FOUND, `This ${what} doesn't exist, or it was removed.`);
export const signedOut = (message: string) => problem(Code.UNAUTHENTICATED, message);
export const slowDown = (message: string) => problem(Code.RESOURCE_EXHAUSTED, message);

/** What a failed gRPC call looks like to the caller. */
export type CallError = { code: number; details: string; metadata?: Metadata };
export const isCallError = (e: unknown): e is CallError => typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'number' && 'details' in e && typeof e.details === 'string';

/** The HTTP status for each gRPC status. Anything else is a 500. */
const HTTP: Partial<Record<number, number>> = {
  [Code.INVALID_ARGUMENT]: 422,
  [Code.NOT_FOUND]: 404,
  [Code.ALREADY_EXISTS]: 409,
  [Code.FAILED_PRECONDITION]: 409,
  [Code.ABORTED]: 409,
  [Code.UNAUTHENTICATED]: 401,
  [Code.PERMISSION_DENIED]: 403,
  [Code.RESOURCE_EXHAUSTED]: 429,
  [Code.UNAVAILABLE]: 503,
  [Code.DEADLINE_EXCEEDED]: 504,
};
export const httpStatus = (code: number) => HTTP[code] ?? 500;
/** True when the other service could not be reached, so nothing is known about the outcome. */
export const isDown = (e: unknown) => isCallError(e) && (e.code === Code.UNAVAILABLE || e.code === Code.DEADLINE_EXCEEDED);
