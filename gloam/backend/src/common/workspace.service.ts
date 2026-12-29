import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { PLANS } from '../core/plans.js';
import { addDays, at, dayOf } from '../core/time.js';
import { Audit, Notice, Usage, Workspace } from '../entities/index.js';
import type { NoticeView, UsageKind } from '../views.js';
import { Problem } from './problem.js';

/** The workspace, its month of credits, its log and its notices. Nearly every part needs one of these. */
@Injectable()
export class WorkspaceService {
  private cached: Workspace | null = null;
  constructor(private readonly db: DataSource) {}

  async find() {
    this.cached ??= await this.db.getRepository(Workspace).findOneBy({ id: 1 });
    return this.cached;
  }
  async get() {
    const workspace = await this.find();
    if (!workspace) throw new Problem(409, 'There is no workspace yet. Open the start page first.');
    return workspace;
  }
  /** Call after the workspace was made or changed. */
  forget() {
    this.cached = null;
  }
  async limits() {
    return PLANS[(await this.get()).plan].limits;
  }

  /** This calendar month, on the workspace's clock. */
  async month() {
    const { timezone: tz } = await this.get();
    const today = dayOf(new Date(), tz);
    const first = `${today.slice(0, 7)}-01`;
    const next = `${addDays(first, 32).slice(0, 7)}-01`;
    return { today, first, next, from: at(first, 0, tz), to: at(next, 0, tz), tz };
  }
  async credits() {
    const month = await this.month();
    const used = (await this.db.getRepository(Usage).createQueryBuilder('u').select('coalesce(sum(u.credits), 0)::int', 'n').where('u.at >= :from', month).getRawOne<{ n: number }>())?.n ?? 0;
    return { used, limit: (await this.limits()).credits, resetsAt: month.to.toISOString() };
  }
  /** Before work that costs credits. */
  async needCredits() {
    const { used, limit } = await this.credits();
    if (used >= limit) throw new Problem(429, `The ${limit.toLocaleString('en-US')} credits of this month are used up. An admin can choose bigger limits in Settings.`);
  }
  async spend(userId: string, kind: UsageKind, model: string, credits: number, ref: string | null, m: EntityManager = this.db.manager) {
    const before = await this.credits();
    await m.insert(Usage, { userId, kind, model, credits, ref });
    const [was, is] = [before.used / before.limit, (before.used + credits) / before.limit];
    if (was < 0.8 && is >= 0.8) await this.notify(null, 'CREDITS', '80% of this month\'s credits are used', `${(before.used + credits).toLocaleString('en-US')} of ${before.limit.toLocaleString('en-US')}`, '/app/usage', m);
  }

  async log(actor: string, action: string, detail = '', m: EntityManager = this.db.manager) {
    await m.insert(Audit, { actor, action, detail });
  }
  /** Without a user it is for everyone. */
  async notify(userId: string | null, kind: NoticeView['kind'], title: string, detail: string, href: string, m: EntityManager = this.db.manager) {
    await m.insert(Notice, { userId, kind, title, detail, href });
  }
}
