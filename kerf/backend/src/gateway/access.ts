import { type CanActivate, createParamDecorator, type ExecutionContext, HttpException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { type Call, inCall, nobody } from '../common/context.js';
import { Peers } from '../common/peers.js';
import { type Area, can, type Level } from '../core/access.js';
import type { User } from '../gen/kerf/identity.js';

export const COOKIE = 'kerf_session';
const PUBLIC = 'public';
const NEED = 'need';
/** Open to people who are not signed in. Every other route needs a session. */
export const Public = () => SetMetadata(PUBLIC, true);
/** The right a route needs. With more than one area, one of them is enough. */
export const Need = (areas: Area | Area[], level: Level = 'view') => SetMetadata(NEED, { areas: [areas].flat(), level });

export type SignedIn = Request & { call: Call; user?: User };
export const Me = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SignedIn>().user);

export function tokenOf(req: Request) {
  for (const part of req.headers.cookie?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=');
    if (key === COOKIE) return value.join('=');
  }
  return '';
}

/** Everything a request does runs inside this, so each gRPC call knows who asked. The guard fills in the name. */
export function startCall(req: Request, res: Response, next: NextFunction) {
  const call = nobody('');
  (req as SignedIn).call = call;
  res.setHeader('X-Request-Id', call.requestId);
  inCall(call, next);
}
export const denied = () => new HttpException({ message: 'Your role does not allow this. Ask an admin if you need it.' }, 403);

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly peers: Peers,
  ) {}
  async canActivate(context: ExecutionContext) {
    const places = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, places)) return true;
    const req = context.switchToHttp().getRequest<SignedIn>();
    const user = await this.peers.identity.check({ token: tokenOf(req) });
    req.user = user;
    Object.assign(req.call, { userId: user.id, actor: user.name, role: user.role });
    const need = this.reflector.getAllAndOverride<{ areas: Area[]; level: Level } | undefined>(NEED, places);
    if (need && !need.areas.some((a) => can(user.role, a, need.level))) throw denied();
    return true;
  }
}
