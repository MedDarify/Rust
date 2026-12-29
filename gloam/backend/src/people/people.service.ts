import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { clash, missing, wrong } from '../common/problem.js';
import { iso, personView } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { PLANS } from '../core/plans.js';
import { hashToken, newToken } from '../core/secrets.js';
import { DAY, isTimezone } from '../core/time.js';
import { Agent, Audit, Invite, Session, User, Workspace } from '../entities/index.js';
import type { AuditPage, People, PlanId, PlanView, Role } from '../views.js';

const PAGE = 30;

@Injectable()
export class PeopleService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
  ) {}

  async list(me: User): Promise<People> {
    const [people, invites] = await Promise.all([
      this.db.getRepository(User).find({ order: { active: 'DESC', name: 'ASC' } }),
      me.role === 'ADMIN' ? this.db.getRepository(Invite).find({ where: { usedAt: IsNull(), expiresAt: MoreThan(new Date()) }, relations: { invitedBy: true }, order: { expiresAt: 'DESC' } }) : [],
    ]);
    return { people: people.map(personView), invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, invitedBy: i.invitedBy.name, expiresAt: iso(i.expiresAt) })) };
  }

  private async needRoom() {
    const { people: limit } = await this.workspace.limits();
    const [people, invites] = await Promise.all([this.db.getRepository(User).countBy({ active: true }), this.db.getRepository(Invite).countBy({ usedAt: IsNull(), expiresAt: MoreThan(new Date()) })]);
    if (people + invites >= limit) throw clash(`Your limits allow ${limit} people. Choose bigger ones under Limits first.`);
  }
  /** The link is shown once. Gloam sends no email, so the admin passes it on. */
  async invite(me: User, email: string, role: Role) {
    if (await this.db.getRepository(User).existsBy({ email })) throw clash('This address already has an account.', 'email');
    await this.db.getRepository(Invite).delete({ email, usedAt: IsNull() });
    await this.needRoom();
    const token = newToken();
    await this.db.getRepository(Invite).insert({ email, role, tokenHash: hashToken(token), invitedById: me.id, expiresAt: new Date(Date.now() + 7 * DAY) });
    await this.workspace.log(me.name, 'Invited a person', email);
    return { token };
  }
  async withdraw(me: User, id: string) {
    const invite = await this.db.getRepository(Invite).findOneBy({ id, usedAt: IsNull() });
    if (!invite) throw missing('invite');
    await this.db.getRepository(Invite).delete({ id });
    await this.workspace.log(me.name, 'Withdrew an invite', invite.email);
    return { ok: true };
  }
  async change(me: User, id: string, change: { role?: Role; active?: boolean }) {
    if (change.active) {
      const person = await this.db.getRepository(User).findOneBy({ id });
      if (person && !person.active) await this.needRoom();
    }
    await this.db.transaction(async (m) => {
      // One change at a time, so that two admins cannot remove each other.
      await m.query('SELECT pg_advisory_xact_lock(2)');
      const person = await m.findOneBy(User, { id });
      if (!person) throw missing('person');
      const loses = person.role === 'ADMIN' && person.active && (change.role === 'MEMBER' || change.active === false);
      if (loses && (await m.countBy(User, { role: 'ADMIN', active: true })) < 2) throw clash('The workspace needs at least one admin. Make someone else an admin first.');
      await m.update(User, { id }, change);
      if (change.active === false) {
        await m.delete(Session, { userId: id });
        // Agents work in the name of their owner.
        await m.update(Agent, { ownerId: id }, { active: false, nextRunAt: null });
      }
      await this.workspace.log(me.name, change.role ? `Made ${person.name} ${change.role === 'ADMIN' ? 'an admin' : 'a member'}` : change.active ? `Opened the account of ${person.name}` : `Closed the account of ${person.name}`, '', m);
    });
    return { ok: true };
  }

  async changeWorkspace(me: User, change: { name?: string; timezone?: string; plan?: PlanId }) {
    if (change.timezone && !isTimezone(change.timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    if (change.plan) {
      const { limits, name } = PLANS[change.plan];
      const [people, agents] = await Promise.all([this.db.getRepository(User).countBy({ active: true }), this.db.getRepository(Agent).countBy({ active: true })]);
      if (people > limits.people) throw clash(`${name} allows ${limits.people} people, and you are ${people}.`);
      if (agents > limits.agents) throw clash(`${name} allows ${limits.agents} active agents, and you have ${agents}. Pause some first.`);
    }
    await this.db.getRepository(Workspace).update({ id: 1 }, change);
    this.workspace.forget();
    await this.workspace.log(me.name, 'Changed the workspace', change.plan ? `Limits: ${PLANS[change.plan].name}` : Object.values(change).join(', '));
    return { ok: true };
  }
  plans = (): PlanView[] => Object.values(PLANS);

  async audit(page: number, search: string): Promise<AuditPage> {
    const query = this.db.getRepository(Audit).createQueryBuilder('a').orderBy('a.at', 'DESC').addOrderBy('a.id').skip(page * PAGE).take(PAGE);
    if (search) query.where('(a.actor ILIKE :q OR a.action ILIKE :q OR a.detail ILIKE :q)', { q: search });
    const [entries, n] = await query.getManyAndCount();
    return { entries: entries.map((a) => ({ id: a.id, actor: a.actor, action: a.action, detail: a.detail, at: iso(a.at) })), page, pages: Math.max(1, Math.ceil(n / PAGE)) };
  }
}
