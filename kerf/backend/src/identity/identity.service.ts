import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Brackets, DataSource, type EntityManager, IsNull, MoreThan, Not } from 'typeorm';
import { call } from '../common/context.js';
import { iso, isoOr } from '../common/database.js';
import { clash, missing, signedOut, slowDown, wrong } from '../common/problem.js';
import { isRole, type Role } from '../core/access.js';
import { fixedId } from '../core/random.js';
import { checkPassword, hashPassword, hashToken, newToken } from '../core/secrets.js';
import { DAY, HOUR, MINUTE } from '../core/time.js';
import { COMPANY, PEOPLE } from '../demo/company.js';
import type * as pb from '../gen/kerf/identity.js';
import { Activity, Company, Invite, Session, User } from './entities.js';

const SESSION = 14 * DAY;
/** Signed out after this long without a click. */
const IDLE = 12 * HOUR;
const TRIES = 8;
const PAGE = 40;

const showUser = (u: User): pb.User => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, active: u.active, lastSeen: isoOr(u.lastSeen) });
const showInvite = (i: Invite): pb.Invite => ({ id: i.id, email: i.email, role: i.role, invitedBy: i.invitedBy, expiresAt: iso(i.expiresAt) });
const showCompany = (c: Company): pb.Company => ({ name: c.name, city: c.city, timezone: process.env.COMPANY_TIMEZONE ?? 'UTC' });
/** For LIKE: % and _ are ordinary characters. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

@Injectable()
export class IdentityService implements OnModuleInit {
  /** Wrong passwords per email address, to slow down guessing. */
  private readonly misses = new Map<string, { n: number; since: number }>();
  /** Checked when the address is unknown, so both cases take the same time. */
  private readonly decoy = hashPassword(newToken());

  constructor(private readonly db: DataSource) {}

  /** The sample company, on the first start with DEMO_PASSWORD. */
  async onModuleInit() {
    const password = process.env.DEMO_PASSWORD;
    if (!password) return;
    const passwordHash = await hashPassword(password);
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.existsBy(Company, { id: 1 })) return;
      await tx.insert(Company, { id: 1, ...COMPANY, sample: true });
      await tx.insert(User, PEOPLE.map(([name, email, role, title]) => ({ id: fixedId(`user:${email}`), name, email, role, title, passwordHash })));
      await this.note(tx, 'admin', 'Loaded the sample company', COMPANY.name);
      new Logger('Sample').log('The sample company is ready');
    });
  }

  private async note(tx: EntityManager, area: string, action: string, detail = '', target: string | null = null, actor = call().actor) {
    await tx.insert(Activity, { id: randomUUID(), at: new Date(), actor, service: 'identity', area, action, detail, target });
  }

  async getSetup(): Promise<pb.Setup> {
    const company = await this.db.manager.findOneBy(Company, { id: 1 });
    return { needed: !company, sample: Boolean(company?.sample), company: company && showCompany(company) };
  }

  async runSetup(input: pb.SetupRequest): Promise<pb.SignedIn> {
    const { company } = input;
    if (!company) throw wrong('Enter a name for your company.', 'company');
    const passwordHash = await hashPassword(input.password);
    const user = await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(1)');
      if (await tx.existsBy(Company, { id: 1 })) throw clash('Kerf is already set up. Sign in instead.');
      await tx.insert(Company, { id: 1, name: company.name, city: company.city });
      const made = await tx.save(tx.create(User, { name: input.name, email: input.email, role: 'ADMIN', passwordHash }));
      await this.note(tx, 'admin', 'Set up Kerf', company.name, null, input.name);
      return made;
    });
    return this.open(user, 'Browser');
  }

  async signIn({ email, password, device }: pb.SignInRequest): Promise<pb.SignedIn> {
    const now = Date.now();
    const miss = this.misses.get(email);
    if (miss && now - miss.since > 15 * MINUTE) this.misses.delete(email);
    else if (miss && miss.n >= TRIES) throw slowDown('Too many tries. Wait 15 minutes and try again.');
    const user = await this.db.manager.findOneBy(User, { email });
    const ok = await checkPassword(password, user?.passwordHash ?? (await this.decoy));
    if (!user || !ok || !user.active) {
      if (this.misses.size > 10_000) this.misses.clear();
      const seen = this.misses.get(email);
      this.misses.set(email, { n: (seen?.n ?? 0) + 1, since: seen?.since ?? now });
      throw signedOut('That email address and password do not belong together.');
    }
    this.misses.delete(email);
    return this.open(user, device);
  }

  private async open(user: User, device: string): Promise<pb.SignedIn> {
    const token = newToken();
    const now = Date.now();
    await this.db.manager.delete(Session, { userId: user.id, expiresAt: Not(MoreThan(new Date())) });
    await this.db.manager.insert(Session, { tokenHash: hashToken(token), userId: user.id, device: device.slice(0, 80) || 'Browser', lastUsed: new Date(now), expiresAt: new Date(now + SESSION) });
    await this.db.manager.update(User, user.id, { lastSeen: new Date(now) });
    return { token, user: showUser(user) };
  }

  async signOut({ token }: pb.Token) {
    await this.db.manager.delete(Session, { tokenHash: hashToken(token) });
    return {};
  }

  private async sessionOf(token: string) {
    const session = token ? await this.db.manager.findOne(Session, { where: { tokenHash: hashToken(token) }, relations: { user: true } }) : null;
    const now = Date.now();
    if (!session || !session.user.active || session.expiresAt.getTime() < now || session.lastUsed.getTime() < now - IDLE) throw signedOut('Sign in to go on.');
    return session;
  }

  async check({ token }: pb.Token): Promise<pb.User> {
    const session = await this.sessionOf(token);
    if (session.lastUsed.getTime() < Date.now() - 5 * MINUTE) {
      const now = new Date();
      await this.db.manager.update(Session, session.id, { lastUsed: now });
      await this.db.manager.update(User, session.userId, { lastSeen: now });
    }
    return showUser(session.user);
  }

  async changePassword({ token, current, next }: pb.ChangePasswordRequest) {
    const session = await this.sessionOf(token);
    if (!(await checkPassword(current, session.user.passwordHash))) throw wrong('That is not your current password.', 'current');
    const passwordHash = await hashPassword(next);
    await this.db.transaction(async (tx) => {
      await tx.update(User, session.userId, { passwordHash });
      await tx.delete(Session, { userId: session.userId, id: Not(session.id) });
      await this.note(tx, 'admin', 'Changed their password');
    });
    return {};
  }

  async listSessions({ token }: pb.Token): Promise<pb.SessionList> {
    const mine = await this.sessionOf(token);
    const rows = await this.db.manager.find(Session, { where: { userId: mine.userId, expiresAt: MoreThan(new Date()) }, order: { lastUsed: 'DESC' } });
    return { sessions: rows.map((s) => ({ id: s.id, device: s.device, createdAt: iso(s.createdAt), lastUsed: iso(s.lastUsed), current: s.id === mine.id })) };
  }

  async endSession({ token, id }: pb.EndSessionRequest) {
    const mine = await this.sessionOf(token);
    const { affected } = await this.db.manager.delete(Session, { id, userId: mine.userId });
    if (!affected) throw missing('session');
    return {};
  }

  async listUsers(): Promise<pb.UserList> {
    const users = await this.db.manager.find(User, { order: { active: 'DESC', name: 'ASC' } });
    return { users: users.map(showUser) };
  }

  async updateUser(input: pb.UpdateUserRequest): Promise<pb.User> {
    return this.db.transaction(async (tx) => {
      // One at a time, so two admins can't remove each other in the same moment.
      await tx.query('SELECT pg_advisory_xact_lock(2)');
      const user = await tx.findOneBy(User, { id: input.id });
      if (!user) throw missing('person');
      const was = { ...user };
      if (input.role != null) {
        if (!isRole(input.role)) throw wrong('Pick a role from the list.', 'role');
        user.role = input.role;
      }
      if (input.active != null) user.active = input.active;
      if (input.name) user.name = input.name;
      if (input.title != null) user.title = input.title;
      const wasAdmin = was.role === 'ADMIN' && was.active;
      if (wasAdmin && !(user.role === 'ADMIN' && user.active) && (await tx.countBy(User, { role: 'ADMIN', active: true })) < 2) throw clash('Someone has to be the admin. Give another person that role first.');
      await tx.save(user);
      if (!user.active) await tx.delete(Session, { userId: user.id });
      const changes = [was.role !== user.role && `role is now ${user.role.toLowerCase()}`, was.active !== user.active && (user.active ? 'may sign in again' : 'may no longer sign in'), (was.name !== user.name || was.title !== user.title) && 'profile updated'].filter(Boolean);
      if (changes.length) await this.note(tx, 'admin', `Changed ${user.name}`, changes.join(', '));
      return showUser(user);
    });
  }

  async listInvites(): Promise<pb.InviteList> {
    const rows = await this.db.manager.find(Invite, { where: { usedAt: IsNull(), expiresAt: MoreThan(new Date()) }, order: { expiresAt: 'DESC' } });
    return { invites: rows.map(showInvite) };
  }

  async createInvite({ email, role }: pb.CreateInviteRequest): Promise<pb.NewInvite> {
    if (!isRole(role)) throw wrong('Pick a role from the list.', 'role');
    const token = newToken();
    return this.db.transaction(async (tx) => {
      if (await tx.existsBy(User, { email })) throw clash('This person already has an account.', 'email');
      await tx.delete(Invite, { email, usedAt: IsNull() });
      const invite = await tx.save(tx.create(Invite, { email, role: role as Role, invitedBy: call().actor, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * DAY) }));
      await this.note(tx, 'admin', `Invited ${email}`, `as ${role.toLowerCase()}`);
      return { invite: showInvite(invite), token };
    });
  }

  async revokeInvite({ id }: { id: string }) {
    const { affected } = await this.db.manager.delete(Invite, { id, usedAt: IsNull() });
    if (!affected) throw missing('invitation');
    return {};
  }

  private async openInvite(tx: EntityManager, token: string) {
    const invite = await tx.findOneBy(Invite, { tokenHash: hashToken(token), usedAt: IsNull(), expiresAt: MoreThan(new Date()) });
    if (!invite) throw missing('invitation');
    return invite;
  }
  async getInvite({ token }: pb.Token) {
    return showInvite(await this.openInvite(this.db.manager, token));
  }

  async acceptInvite({ token, name, password }: pb.AcceptInviteRequest): Promise<pb.SignedIn> {
    const passwordHash = await hashPassword(password);
    const user = await this.db.transaction(async (tx) => {
      const invite = await this.openInvite(tx, token);
      const { affected } = await tx.update(Invite, { id: invite.id, usedAt: IsNull() }, { usedAt: new Date() });
      if (!affected || (await tx.existsBy(User, { email: invite.email }))) throw clash('This invitation was already used. Sign in instead.');
      const made = await tx.save(tx.create(User, { name, email: invite.email, role: invite.role, passwordHash }));
      await this.note(tx, 'admin', 'Joined', `as ${invite.role.toLowerCase()}`, null, name);
      return made;
    });
    return this.open(user, 'Browser');
  }

  async getCompany(): Promise<pb.Company> {
    const company = await this.db.manager.findOneBy(Company, { id: 1 });
    if (!company) throw missing('company');
    return showCompany(company);
  }
  async updateCompany({ name, city }: pb.Company): Promise<pb.Company> {
    await this.db.transaction(async (tx) => {
      await tx.update(Company, { id: 1 }, { name, city });
      await this.note(tx, 'admin', 'Changed the company', name);
    });
    return this.getCompany();
  }

  async record({ events }: pb.ActivityBatch) {
    if (events.length) await this.db.createQueryBuilder().insert().into(Activity).values(events.map((e) => ({ ...e, at: new Date(e.at) }))).orIgnore().execute();
    return {};
  }

  async listActivity({ q, area, target, page }: pb.ActivityQuery): Promise<pb.ActivityPage> {
    const find = this.db.manager.createQueryBuilder(Activity, 'a').orderBy('a.at', 'DESC').take(PAGE).skip(page * PAGE);
    if (area) find.andWhere('a.area = :area', { area });
    if (target) find.andWhere('a.target = :target', { target });
    if (q) find.andWhere(new Brackets((b) => b.where('a.actor ILIKE :q', { q: like(q) }).orWhere('a.action ILIKE :q').orWhere('a.detail ILIKE :q')));
    const [rows, total] = await find.getManyAndCount();
    return { events: rows.map((a) => ({ ...a, at: iso(a.at) })), total };
  }
}
