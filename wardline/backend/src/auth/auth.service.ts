import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, LessThan, Not, type EntityManager } from 'typeorm';
import { AuditService } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { clash, missing, Problem, wrong } from '../common/problem.js';
import { AGENT_KINDS, AGENTS } from '../core/agents.js';
import { MATRIX } from '../core/permissions.js';
import { checkPassword, hashPassword, hashToken, newToken } from '../core/secrets.js';
import { DAY, isTimezone, MINUTE, offsetOf } from '../core/time.js';
import { PEOPLE } from '../demo/people.js';
import { Agent, Invite, Location, Network, Session, User } from '../entities/index.js';

const SESSION = 14 * DAY;
const TRIES = 8;

@Injectable()
export class AuthService {
  /** Wrong passwords per email address, to slow down guessing. */
  private readonly misses = new Map<string, { n: number; since: number }>();
  /** Checked when the address is unknown, so both cases take the same time. */
  private readonly decoy = hashPassword(newToken());

  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  async state() {
    const network = await this.clock.find();
    return { ready: !!network, network: network?.name ?? null, samples: network?.demo ? PEOPLE.map(([name, email, role]) => ({ name, email, role })) : [] };
  }

  async setup(input: { network: string; timezone: string; location: string; name: string; email: string; password: string }) {
    if (!isTimezone(input.timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    const passwordHash = await hashPassword(input.password);
    const user = await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(1)');
      if (await m.existsBy(Network, { id: 1 })) throw clash('This installation is already set up. Sign in instead.');
      await m.insert(Network, { id: 1, name: input.network, timezone: input.timezone });
      await m.insert(Location, { name: input.location, short: input.location.split(' ')[0], kind: 'HOSPITAL' });
      await m.insert(Agent, AGENT_KINDS.map((kind) => ({ kind, limit: AGENTS[kind].limit.start })));
      const made = await m.save(m.create(User, { name: input.name, email: input.email, passwordHash, role: 'ADMIN' }));
      await this.audit.log(m, made, 'admin', 'Set up the network', input.network);
      return made;
    });
    this.clock.forget();
    return this.open(user);
  }

  async login(email: string, password: string) {
    const now = Date.now();
    const miss = this.misses.get(email);
    if (miss && now - miss.since > 15 * MINUTE) this.misses.delete(email);
    else if (miss && miss.n >= TRIES) throw new Problem(429, 'Too many tries. Wait 15 minutes and try again.');
    const user = await this.db.getRepository(User).findOneBy({ email });
    const ok = await checkPassword(password, user?.passwordHash ?? (await this.decoy));
    if (!user || !ok || !user.active) {
      if (this.misses.size > 10_000) this.misses.clear();
      const seen = this.misses.get(email);
      this.misses.set(email, { n: (seen?.n ?? 0) + 1, since: seen?.since ?? now });
      throw new Problem(401, 'Wrong email or password.');
    }
    this.misses.delete(email);
    await this.db.getRepository(Session).delete({ expiresAt: LessThan(new Date()) });
    return this.open(user);
  }

  private async open(user: User) {
    const token = newToken();
    await this.db.getRepository(Session).insert({ tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + SESSION) });
    return { token, maxAge: SESSION };
  }

  async logout(token: string | undefined) {
    if (token) await this.db.getRepository(Session).delete({ tokenHash: hashToken(token) });
  }

  async me(user: User) {
    const { name, timezone, demo } = await this.clock.network();
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role }, network: { name, timezone, demo, offset: offsetOf(new Date(), timezone) }, can: MATRIX[user.role] };
  }

  async rename(user: User, name: string) {
    await this.db.getRepository(User).update({ id: user.id }, { name });
    return { ok: true };
  }

  async changePassword(user: User, current: string, next: string, token: string | undefined) {
    if (!(await checkPassword(current, user.passwordHash))) throw wrong('That is not your current password.', 'current');
    const passwordHash = await hashPassword(next);
    await this.db.transaction(async (m) => {
      await m.update(User, { id: user.id }, { passwordHash });
      // Every other device has to sign in again.
      await m.delete(Session, { userId: user.id, tokenHash: Not(hashToken(token ?? '')) });
      await this.audit.log(m, user, 'admin', 'Changed their password', '', user.id);
    });
    return { ok: true };
  }

  private async openInvite(m: EntityManager, token: string) {
    const invite = await m.findOne(Invite, { where: { tokenHash: hashToken(token), usedAt: IsNull() }, relations: { invitedBy: true } });
    if (!invite || invite.expiresAt < new Date()) throw missing('invite');
    return invite;
  }

  async invite(token: string) {
    const invite = await this.openInvite(this.db.manager, token);
    return { email: invite.email, role: invite.role, invitedBy: invite.invitedBy.name, network: (await this.clock.network()).name };
  }

  async accept(token: string, name: string, password: string) {
    const passwordHash = await hashPassword(password);
    const user = await this.db.transaction(async (m) => {
      const invite = await this.openInvite(m, token);
      const used = await m.update(Invite, { id: invite.id, usedAt: IsNull() }, { usedAt: new Date() });
      if (!used.affected) throw missing('invite');
      if (await m.existsBy(User, { email: invite.email })) throw clash('This address already has an account. Sign in instead.');
      const made = await m.save(m.create(User, { name, email: invite.email, passwordHash, role: invite.role }));
      await this.audit.log(m, made, 'admin', 'Joined the network', invite.role, made.id);
      return made;
    });
    return this.open(user);
  }
}
