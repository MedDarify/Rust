import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { hashToken } from '../../core/secrets.js';
import { DAY, MINUTE } from '../../core/time.js';
import { Session, type User } from '../entities/index.js';
import { Problem } from './problem.js';

export const COOKIE = 'porchlight_session';
/** Signed out after this long without a click. */
const IDLE = 7 * DAY;

const PUBLIC = 'public';
const OWNER = 'owner';
/** Open to people who are not signed in. Every other route needs a session. */
export const Public = () => SetMetadata(PUBLIC, true);
/** Only for the owner of the shop. */
export const OwnerOnly = () => SetMetadata(OWNER, true);

type SignedIn = Request & { user?: User; tokenHash?: string };
export const Me = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SignedIn>().user);

export function readCookie(req: Request, name: string) {
  for (const part of req.headers.cookie?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return undefined;
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DataSource,
  ) {}

  async canActivate(context: ExecutionContext) {
    const places = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, places)) return true;
    const req = context.switchToHttp().getRequest<SignedIn>();
    const user = await this.userOf(readCookie(req, COOKIE));
    if (!user) throw new Problem(401, 'Sign in to go on.');
    req.user = user;
    if (this.reflector.getAllAndOverride<boolean>(OWNER, places) && user.role !== 'OWNER') throw new Problem(403, 'Only the owner can do this.');
    return true;
  }

  private async userOf(token: string | undefined) {
    if (!token) return null;
    const sessions = this.db.getRepository(Session);
    const session = await sessions.findOne({ where: { tokenHash: hashToken(token) }, relations: { user: true } });
    const now = Date.now();
    if (!session || !session.user.active || session.expiresAt.getTime() < now || session.lastUsed.getTime() < now - IDLE) return null;
    if (session.lastUsed.getTime() < now - 5 * MINUTE) await sessions.update({ id: session.id }, { lastUsed: new Date(now) });
    return session.user;
  }
}
