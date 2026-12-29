import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DataSource, type EntityManager, In, IsNull, MoreThan, Not } from 'typeorm';
import { call } from '../common/context.js';
import { nextNumber } from '../common/counter.js';
import { iso, isoOr } from '../common/database.js';
import { log } from '../common/outbox.js';
import { clash, missing, wrong } from '../common/problem.js';
import { daysAgo, today, zone } from '../common/zone.js';
import { add, EMPTY, oee, type Shift } from '../core/oee.js';
import { MINUTE, perDay } from '../core/time.js';
import type { Id } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/production.js';
import { Downtime, Operation, ShiftLog, Ticket, WorkCenter } from './entities.js';
import { showCenter, showOp, showTicket } from './views.js';

/** The machines: what they do now, why they stand still, and how well they did. */
@Injectable()
export class FloorService implements OnApplicationShutdown {
  /** Everything that happens here. Each open browser listens through the gateway. */
  readonly events = new Subject<pb.FloorEvent>();
  constructor(private readonly db: DataSource) {}
  /** Ends the open streams, so the server can stop. */
  onApplicationShutdown() {
    this.events.complete();
  }

  /** Call this after the change is saved, never inside the transaction. */
  async tell(kind: pb.FloorEvent['kind'], text: string, centerId?: string | null, workOrderId?: string) {
    if (!this.events.observed) return;
    const center = centerId ? (await this.centers([centerId]))[0] : null;
    this.events.next({ kind, at: iso(new Date()), text, center, workOrderId });
  }

  async centers(ids?: string[]): Promise<pb.WorkCenter[]> {
    const centers = await this.db.manager.find(WorkCenter, { where: ids ? { id: In(ids) } : {}, order: { position: 'ASC' } });
    const running = await this.db.manager.find(Operation, { where: { status: 'RUNNING', ...(ids && { centerId: In(ids) }) }, relations: { workOrder: true } });
    const logs = await this.db.manager.find(ShiftLog, { where: { day: MoreThan(daysAgo(2)), ...(ids && { centerId: In(ids) }) } });
    return centers.map((c) => showCenter(c, running.find((o) => o.centerId === c.id), oee(logs.filter((l) => l.centerId === c.id).reduce(add, EMPTY)).oee));
  }
  async getFloor(): Promise<pb.Floor> {
    return { centers: await this.centers() };
  }

  async getWorkCenter({ id }: Id): Promise<pb.WorkCenterDetail> {
    const [center] = await this.centers([id]);
    if (!center) throw missing('machine');
    const m = this.db.manager;
    const [queue, downtimes, tickets, logs] = await Promise.all([
      m.find(Operation, { where: { centerId: id, status: Not('DONE') }, relations: { workOrder: true, center: true }, order: { plannedStart: 'ASC' }, take: 20 }),
      m.find(Downtime, { where: { centerId: id }, order: { from: 'DESC' }, take: 12 }),
      m.find(Ticket, { where: { centerId: id }, relations: { center: true }, order: { openedAt: 'DESC' }, take: 8 }),
      m.find(ShiftLog, { where: { centerId: id, day: MoreThan(daysAgo(30)) }, order: { day: 'ASC' } }),
    ]);
    return {
      center,
      queue: queue.map((o) => showOp(o)),
      downtimes: downtimes.map((d) => ({ id: d.id, reason: d.reason, from: iso(d.from), to: isoOr(d.to), minutes: Math.round(((d.to?.getTime() ?? Date.now()) - d.from.getTime()) / MINUTE) })),
      tickets: tickets.map(showTicket),
      days: logs.map((l) => ({ day: l.day, ...oee(l) })),
    };
  }

  /** Adds minutes and parts to the log of a machine. */
  async addToLog(tx: EntityManager, centerId: string, day: string, s: Partial<Shift>) {
    const v = { ...EMPTY, ...s };
    await tx.query(
      `INSERT INTO shift_log (day, center_id, run, down, setup, ideal, good, scrap) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (day, center_id) DO UPDATE SET run = shift_log.run + $3, down = shift_log.down + $4, setup = shift_log.setup + $5, ideal = shift_log.ideal + $6, good = shift_log.good + $7, scrap = shift_log.scrap + $8`,
      [day, centerId, v.run, v.down, v.setup, v.ideal, v.good, v.scrap],
    );
  }
  /** Counts the time since the last report: first the setup, then the run. */
  async credit(tx: EntityManager, op: Operation, parts: { good: number; scrap: number }) {
    const now = Date.now();
    const from = (op.loggedAt ?? op.startedAt)?.getTime() ?? now;
    const setupEnd = Math.min(now, Math.max(from, (op.startedAt?.getTime() ?? now) + op.setupMinutes * MINUTE));
    for (const { day, minutes } of perDay(from, setupEnd, zone())) await this.addToLog(tx, op.centerId, day, { setup: minutes });
    for (const { day, minutes } of perDay(setupEnd, now, zone())) await this.addToLog(tx, op.centerId, day, { run: minutes });
    if (parts.good || parts.scrap) await this.addToLog(tx, op.centerId, today(), { ...parts, ideal: (parts.good + parts.scrap) * op.runMinutes });
    op.loggedAt = new Date(now);
  }

  async setState(tx: EntityManager, id: string, state: WorkCenter['state'], note: string | null = null) {
    await tx.update(WorkCenter, id, { state, stateSince: new Date(), stateNote: note });
  }

  /** A person says that a machine stopped or works again. */
  async setWorkCenterState({ id, state, reason }: pb.SetStateRequest): Promise<pb.WorkCenter> {
    const name = await this.db.transaction(async (tx) => {
      const center = await tx.findOne(WorkCenter, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!center) throw missing('machine');
      const op = await tx.findOneBy(Operation, { centerId: id, status: 'RUNNING' });
      if (state === 'DOWN') {
        if (center.state === 'DOWN') throw clash('This machine is already marked as stopped.');
        if (!reason) throw wrong('Say why it stopped.', 'reason');
        if (op) {
          await this.credit(tx, op, { good: 0, scrap: 0 });
          await tx.save(op);
        }
        await tx.insert(Downtime, { centerId: id, reason, from: new Date() });
        await this.setState(tx, id, 'DOWN', reason);
        await log(tx, 'floor', `Stopped ${center.name}`, reason, `work-centers/${id}`);
      } else if (state === 'IDLE') {
        if (center.state !== 'DOWN') throw clash('This machine is not stopped.');
        const stop = await tx.findOneBy(Downtime, { centerId: id, to: IsNull() });
        const now = new Date();
        if (stop) {
          await tx.update(Downtime, stop.id, { to: now });
          for (const { day, minutes } of perDay(stop.from.getTime(), now.getTime(), zone())) await this.addToLog(tx, id, day, { down: minutes });
        }
        if (op) await tx.update(Operation, op.id, { loggedAt: now });
        await this.setState(tx, id, op ? 'RUNNING' : 'IDLE');
        await log(tx, 'floor', `Started ${center.name} again`, stop?.reason ?? '', `work-centers/${id}`);
      } else throw wrong('A machine can be stopped or started again. The rest follows from its work.');
      return center.name;
    });
    await this.tell('STATE', state === 'DOWN' ? `${name} stopped: ${reason}` : `${name} works again`, id);
    return (await this.centers([id]))[0];
  }

  async listTickets({ status }: pb.TicketQuery): Promise<pb.TicketList> {
    const where = status === 'OPEN' ? { status: Not('DONE' as const) } : status === 'DONE' ? { status: 'DONE' as const } : {};
    const rows = await this.db.manager.find(Ticket, { where, relations: { center: true }, order: { openedAt: 'DESC' }, take: 100 });
    return { tickets: rows.map(showTicket) };
  }
  private async ticket(id: string) {
    const ticket = await this.db.manager.findOne(Ticket, { where: { id }, relations: { center: true } });
    if (!ticket) throw missing('ticket');
    return showTicket(ticket);
  }
  async openTicket(q: pb.OpenTicketRequest): Promise<pb.Ticket> {
    if (q.key) {
      const same = await this.db.manager.findOneBy(Ticket, { key: q.key });
      if (same) return this.ticket(same.id);
    }
    const { id, name, number } = await this.db.transaction(async (tx) => {
      const center = await tx.findOneBy(WorkCenter, { id: q.centerId });
      if (!center) throw missing('machine');
      const made = await tx.save(tx.create(Ticket, { number: await nextNumber(tx, 'MT', 401), centerId: center.id, title: q.title, detail: q.detail, severity: q.severity as Ticket['severity'], openedBy: call().actor, key: q.key ?? null }));
      await log(tx, 'floor', `Opened ${made.number}`, `${center.name}: ${q.title}`, `work-centers/${center.id}`);
      return { id: made.id, name: center.name, number: made.number };
    });
    await this.tell('TICKET', `${number} for ${name}: ${q.title}`, q.centerId);
    return this.ticket(id);
  }
  async moveTicket({ id, action }: pb.MoveRequest): Promise<pb.Ticket> {
    await this.db.transaction(async (tx) => {
      const t = await tx.findOne(Ticket, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!t) throw missing('ticket');
      const next = action === 'START' && t.status === 'OPEN' ? 'STARTED' : action === 'DONE' && t.status !== 'DONE' ? 'DONE' : null;
      if (!next) throw clash('This ticket has moved on already. Reload to see it.');
      await tx.update(Ticket, id, { status: next, closedAt: next === 'DONE' ? new Date() : null });
      await log(tx, 'floor', `${next === 'DONE' ? 'Finished' : 'Started'} ${t.number}`, t.title, `work-centers/${t.centerId}`);
    });
    return this.ticket(id);
  }
  watchFloor() {
    return this.events.asObservable();
  }
}
