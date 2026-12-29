import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, LessThan, MoreThan, Not } from 'typeorm';
import { ALERTS, allHelpers, HOURS, RULES } from '../../core/defaults.js';
import { faceOf } from '../../core/face.js';
import { checkPassword, hashPassword, hashToken, newToken } from '../../core/secrets.js';
import { DAY, isTimezone, MINUTE } from '../../core/time.js';
import type { Me, Start } from '../../views.js';
import { clash, Problem, wrong } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { Answer, Helper, Notice, Person, Session, Shop, User } from '../entities/index.js';
import { KnowledgeService } from '../team/knowledge.service.js';
import { memberView, shopView } from '../views.js';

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
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  async state(): Promise<Start> {
    const shop = await this.desk.find();
    return { ready: !!shop, shop: shop?.name ?? null, sample: shop?.sample ?? false };
  }

  async setup(input: { shop: string; timezone: string; phone: string; about: string; name: string; email: string; password: string }, device: string) {
    if (!isTimezone(input.timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    const passwordHash = await hashPassword(input.password);
    const user = await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(1)');
      if (await m.existsBy(Shop, { id: 1 })) throw clash('This shop is already set up. Sign in instead.');
      await m.insert(Shop, { id: 1, name: input.shop, owner: input.name, timezone: input.timezone, phone: input.phone, about: input.about, hours: HOURS, rules: RULES, alerts: ALERTS });
      await m.insert(Helper, allHelpers(input.shop));
      return m.save(m.create(User, { name: input.name, email: input.email, passwordHash, role: 'OWNER', job: 'Owner', phone: input.phone, face: faceOf(input.name) }));
    });
    this.desk.forget();
    await this.desk.work((w) => this.knowledge.everything(w));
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
    await this.db.getRepository(Session).insert({ tokenHash: hashToken(token), userId: user.id, device: device.slice(0, 200), expiresAt: new Date(Date.now() + SESSION) });
    return { token, maxAge: SESSION };
  }
  async logout(token: string | undefined) {
    if (token) await this.db.getRepository(Session).delete({ tokenHash: hashToken(token) });
  }

  async me(user: User): Promise<Me> {
    const shop = await this.desk.shop();
    const m = this.db.manager;
    const [waiting, answers, unseen] = await Promise.all([m.countBy(Person, { waitingSince: Not(IsNull()) }), m.countBy(Answer, { state: 'WAITING' }), m.countBy(Notice, { at: MoreThan(user.bellSeenAt) })]);
    return { user: memberView(user), shop: shopView(shop), waiting, answers, unseen };
  }
  async change(user: User, input: { name?: string; phone?: string; job?: string }) {
    await this.db.getRepository(User).update({ id: user.id }, input);
    return { ok: true };
  }
  async changePassword(user: User, current: string, next: string, token: string | undefined) {
    if (!(await checkPassword(current, user.passwordHash))) throw wrong('That is not your current password.', 'current');
    const passwordHash = await hashPassword(next);
    await this.db.transaction(async (m) => {
      await m.update(User, { id: user.id }, { passwordHash });
      // Every other device has to sign in again.
      await m.delete(Session, { userId: user.id, tokenHash: Not(hashToken(token ?? '')) });
    });
    return { ok: true };
  }
}
