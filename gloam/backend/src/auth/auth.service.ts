import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull, LessThan, Not } from 'typeorm';
import { clash, missing, Problem, wrong } from '../common/problem.js';
import { iso, personView } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { prefsOf } from '../core/prefs.js';
import { checkPassword, hashPassword, hashToken, newToken } from '../core/secrets.js';
import { DAY, isTimezone, MINUTE, offsetOf } from '../core/time.js';
import { Approval, Invite, Memory, Session, User, Workspace } from '../entities/index.js';
import type { DeviceView, Me, MemoryView, Prefs, Start } from '../views.js';

const SESSION = 30 * DAY;
const TRIES = 8;

@Injectable()
export class AuthService {
  /** Wrong passwords per email address, to slow down guessing. */
  private readonly misses = new Map<string, { n: number; since: number }>();
  /** Checked when the address is unknown, so both cases take the same time. */
  private readonly decoy = hashPassword(newToken());

  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
  ) {}

  async state(): Promise<Start> {
    const w = await this.workspace.find();
    return { ready: !!w, workspace: w?.name ?? null, sample: w?.sample ?? false };
  }

  async setup(input: { workspace: string; timezone: string; name: string; email: string; password: string }, device: string) {
    if (!isTimezone(input.timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    const passwordHash = await hashPassword(input.password);
    const user = await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(1)');
      if (await m.existsBy(Workspace, { id: 1 })) throw clash('This workspace already exists. Sign in instead.');
      await m.insert(Workspace, { id: 1, name: input.workspace, timezone: input.timezone });
      const made = await m.save(m.create(User, { name: input.name, email: input.email, passwordHash, role: 'ADMIN' }));
      await this.workspace.log(made.name, 'Started the workspace', input.workspace, m);
      return made;
    });
    this.workspace.forget();
    return this.open(user, device);
  }

  async login(email: string, password: string, device: string) {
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
    return this.open(user, device);
  }

  private async open(user: User, device: string) {
    const token = newToken();
    await this.db.getRepository(Session).insert({ tokenHash: hashToken(token), userId: user.id, device: deviceName(device), expiresAt: new Date(Date.now() + SESSION) });
    return { token, maxAge: SESSION };
  }
  async logout(token: string | undefined) {
    if (token) await this.db.getRepository(Session).delete({ tokenHash: hashToken(token) });
  }

  async me(user: User): Promise<Me> {
    const w = await this.workspace.get();
    const [credits, waiting] = await Promise.all([this.workspace.credits(), this.db.getRepository(Approval).countBy({ state: 'WAITING' })]);
    return { user: personView(user), prefs: prefsOf(user.prefs), workspace: { name: w.name, timezone: w.timezone, sample: w.sample, plan: w.plan, offset: offsetOf(new Date(), w.timezone) }, credits, waiting };
  }
  async change(user: User, { name, ...prefs }: Partial<Prefs> & { name?: string }) {
    await this.db.getRepository(User).update({ id: user.id }, { ...(name && { name }), prefs: { ...user.prefs, ...prefs } });
    return { ok: true };
  }

  async changePassword(user: User, current: string, next: string, token: string | undefined) {
    if (!(await checkPassword(current, user.passwordHash))) throw wrong('That is not your current password.', 'current');
    const passwordHash = await hashPassword(next);
    await this.db.transaction(async (m) => {
      await m.update(User, { id: user.id }, { passwordHash });
      // Every other device has to sign in again.
      await m.delete(Session, { userId: user.id, tokenHash: Not(hashToken(token ?? '')) });
      await this.workspace.log(user.name, 'Changed their password', '', m);
    });
    return { ok: true };
  }

  async devices(user: User, token: string | undefined): Promise<DeviceView[]> {
    const own = await this.db.getRepository(Session).find({ where: { userId: user.id }, order: { lastUsed: 'DESC' } });
    return own.map((s) => ({ id: s.id, device: s.device || 'Unknown device', lastUsed: iso(s.lastUsed), current: s.tokenHash === hashToken(token ?? '') }));
  }
  async signOutDevice(user: User, id: string) {
    await this.db.getRepository(Session).delete({ id, userId: user.id });
    return { ok: true };
  }

  async memories(user: User): Promise<MemoryView[]> {
    return (await this.db.getRepository(Memory).find({ where: { userId: user.id }, order: { at: 'DESC' } })).map((m) => ({ id: m.id, text: m.text, at: iso(m.at) }));
  }
  async addMemory(user: User, text: string) {
    if ((await this.db.getRepository(Memory).countBy({ userId: user.id })) >= 100) throw clash('Memory is full with 100 entries. Delete some first.');
    await this.db.getRepository(Memory).insert({ userId: user.id, text });
    return { ok: true };
  }
  async forget(user: User, id?: string) {
    await this.db.getRepository(Memory).delete({ userId: user.id, ...(id && { id }) });
    return { ok: true };
  }

  private async openInvite(m: EntityManager, token: string) {
    const invite = await m.findOne(Invite, { where: { tokenHash: hashToken(token), usedAt: IsNull() }, relations: { invitedBy: true } });
    if (!invite || invite.expiresAt < new Date()) throw missing('invite');
    return invite;
  }
  async invite(token: string) {
    const invite = await this.openInvite(this.db.manager, token);
    return { email: invite.email, role: invite.role, invitedBy: invite.invitedBy.name, workspace: (await this.workspace.get()).name };
  }
  async accept(token: string, name: string, password: string, device: string) {
    const passwordHash = await hashPassword(password);
    const user = await this.db.transaction(async (m) => {
      const invite = await this.openInvite(m, token);
      const used = await m.update(Invite, { id: invite.id, usedAt: IsNull() }, { usedAt: new Date() });
      if (!used.affected) throw missing('invite');
      if (await m.existsBy(User, { email: invite.email })) throw clash('This address already has an account. Sign in instead.');
      const made = await m.save(m.create(User, { name, email: invite.email, passwordHash, role: invite.role }));
      await this.workspace.log(name, 'Joined the workspace', '', m);
      await this.workspace.notify(null, 'PEOPLE', `${name} joined the workspace`, `Invited by ${invite.invitedBy.name}`, '/app/settings/people', m);
      return made;
    });
    return this.open(user, device);
  }
}

/** "Chrome on macOS" from the long line a browser sends. */
export function deviceName(agent: string) {
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([k]) => agent.includes(k))?.[1];
  const system = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Mac OS', 'macOS'], ['Windows', 'Windows'], ['Linux', 'Linux']].find(([k]) => agent.includes(k))?.[1];
  return browser ? `${browser}${system ? ` on ${system}` : ''}` : agent.split('/')[0].slice(0, 40);
}
