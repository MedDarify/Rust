import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { AuditService } from '../common/audit.service.js';
import { ClockService } from '../common/clock.service.js';
import { like } from '../common/fields.js';
import { clash, missing, wrong } from '../common/problem.js';
import { AREAS, MATRIX } from '../core/permissions.js';
import { hashToken, newToken } from '../core/secrets.js';
import { DAY, isTimezone } from '../core/time.js';
import { DENIAL_REASONS, PAYERS } from '../core/claims.js';
import { LAB_TESTS } from '../core/labs.js';
import { VISIT_KINDS } from '../core/visits.js';
import { AuditLog, Bed, Department, Invite, Location, Network, type Role, ROLES, Session, Staff, Unit, User } from '../entities/index.js';

const PAGE = 25;

@Injectable()
export class NetworkService {
  constructor(
    private readonly db: DataSource,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
  ) {}

  /** What the forms and filters choose from. */
  async lists() {
    const m = this.db.manager;
    const [locations, departments, units, doctors] = await Promise.all([
      m.find(Location, { order: { kind: 'ASC', name: 'ASC' } }),
      m.find(Department, { order: { name: 'ASC' } }),
      m.query<{ id: string; name: string; code: string; locationId: string; departmentId: string; nurseRatio: number; beds: number }[]>(
        `SELECT u.id, u.name, u.code, u.location_id AS "locationId", u.department_id AS "departmentId", u.nurse_ratio AS "nurseRatio", (SELECT count(*)::int FROM beds b WHERE b.unit_id = u.id) AS beds FROM units u ORDER BY u.name`,
      ),
      m.find(Staff, { where: { kind: 'DOCTOR', active: true }, select: { id: true, name: true, departmentId: true, locationId: true, workDays: true, startMinute: true, endMinute: true }, order: { name: 'ASC' } }),
    ]);
    return { locations, departments, units, doctors, visitKinds: VISIT_KINDS.map(({ name, minutes, cents }) => ({ name, minutes, cents })), labTests: LAB_TESTS, payers: PAYERS, denialReasons: DENIAL_REASONS };
  }

  roles() {
    return { areas: AREAS, roles: ROLES, matrix: MATRIX };
  }

  async update(user: User, name: string, timezone: string) {
    if (!isTimezone(timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    await this.db.transaction(async (m) => {
      await m.update(Network, { id: 1 }, { name, timezone });
      await this.audit.log(m, user, 'admin', 'Changed the network', `${name}, ${timezone}`);
    });
    this.clock.forget();
    return { ok: true };
  }

  async addLocation(user: User, input: { name: string; kind: 'HOSPITAL' | 'CLINIC' }) {
    return this.db.transaction(async (m) => {
      if (await m.existsBy(Location, { name: input.name })) throw clash('There is already a location with this name.', 'name');
      const made = await m.save(m.create(Location, { ...input, short: input.name.split(' ')[0] }));
      await this.audit.log(m, user, 'admin', 'Added a location', input.name, made.id);
      return { id: made.id };
    });
  }

  async addDepartment(user: User, name: string) {
    return this.db.transaction(async (m) => {
      if (await m.existsBy(Department, { name })) throw clash('There is already a department with this name.', 'name');
      const made = await m.save(m.create(Department, { name }));
      await this.audit.log(m, user, 'admin', 'Added a department', name, made.id);
      return { id: made.id };
    });
  }

  async addUnit(user: User, input: { name: string; code: string; locationId: string; departmentId: string; beds: number; nurseRatio: number }) {
    return this.db.transaction(async (m) => {
      const location = await m.findOneBy(Location, { id: input.locationId });
      if (!location) throw wrong('Pick a location.', 'locationId');
      if (location.kind !== 'HOSPITAL') throw wrong('Wards with beds can only be in a hospital.', 'locationId');
      if (!(await m.existsBy(Department, { id: input.departmentId }))) throw wrong('Pick a department.', 'departmentId');
      if (await m.existsBy(Unit, { code: input.code })) throw clash('Another ward already uses this code.', 'code');
      const { beds, ...rest } = input;
      const unit = await m.save(m.create(Unit, rest));
      await m.insert(Bed, Array.from({ length: beds }, (_, i) => ({ unitId: unit.id, label: `${input.code}-${String(i + 1).padStart(2, '0')}` })));
      await this.audit.log(m, user, 'admin', 'Added a ward', `${input.name}, ${beds} beds`, unit.id);
      return { id: unit.id };
    });
  }

  async users() {
    const m = this.db.manager;
    const people = await m.query<{ id: string; name: string; email: string; role: Role; active: boolean; lastSeen: Date | null }[]>(
      `SELECT u.id, u.name, u.email, u.role, u.active, (SELECT max(s.last_used) FROM sessions s WHERE s.user_id = u.id) AS "lastSeen" FROM users u ORDER BY u.active DESC, u.name`,
    );
    const invites = await m.find(Invite, { where: { usedAt: IsNull(), expiresAt: MoreThan(new Date()) }, relations: { invitedBy: true }, order: { createdAt: 'DESC' } });
    return { people, invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, invitedBy: i.invitedBy.name, expiresAt: i.expiresAt })) };
  }

  async invite(user: User, input: { email: string; role: Role }) {
    const token = newToken();
    await this.db.transaction(async (m) => {
      if (await m.existsBy(User, { email: input.email })) throw clash('This person already has an account.', 'email');
      await m.delete(Invite, { email: input.email, usedAt: IsNull() });
      const made = await m.save(m.create(Invite, { ...input, tokenHash: hashToken(token), invitedById: user.id, expiresAt: new Date(Date.now() + 7 * DAY) }));
      await this.audit.log(m, user, 'admin', 'Invited someone', `${input.email} as ${input.role}`, made.id);
    });
    return { link: `/invite/${token}` };
  }

  async cancelInvite(user: User, id: string) {
    await this.db.transaction(async (m) => {
      const invite = await m.findOneBy(Invite, { id, usedAt: IsNull() });
      if (!invite) throw missing('invite');
      await m.delete(Invite, { id });
      await this.audit.log(m, user, 'admin', 'Cancelled an invite', invite.email, id);
    });
    return { ok: true };
  }

  async updateUser(user: User, id: string, change: { role?: Role; active?: boolean }) {
    if (id === user.id) throw clash("You can't change your own role or switch yourself off. Ask another admin.");
    await this.db.transaction(async (m) => {
      const other = await m.findOneBy(User, { id });
      if (!other) throw missing('person');
      await m.update(User, { id }, change);
      if (change.active === false) await m.delete(Session, { userId: id });
      const what = change.role ? `${other.name} is now ${change.role}` : `${other.name} was switched ${change.active ? 'on' : 'off'}`;
      await this.audit.log(m, user, 'admin', 'Changed an account', what, id);
    });
    return { ok: true };
  }

  async log(filter: { q: string; area: string; agents: boolean; page: number }) {
    const query = this.db.getRepository(AuditLog).createQueryBuilder('l').orderBy('l.at', 'DESC').addOrderBy('l.id').take(PAGE).skip(filter.page * PAGE);
    if (filter.area) query.andWhere('l.area = :area', { area: filter.area });
    if (filter.agents) query.andWhere('l.agent IS NOT NULL');
    if (filter.q) query.andWhere('(l.actor ILIKE :q OR l.action ILIKE :q OR l.detail ILIKE :q)', { q: like(filter.q) });
    const [lines, total] = await query.getManyAndCount();
    return { lines, total, page: filter.page, pages: Math.ceil(total / PAGE) };
  }
}
