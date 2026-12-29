import { Injectable, Logger } from '@nestjs/common';
import { Brackets, DataSource, type EntityManager, In, IsNull, Not } from 'typeorm';
import { call } from '../common/context.js';
import { nextNumber } from '../common/counter.js';
import { log, noteWorkOrder } from '../common/outbox.js';
import { Peers } from '../common/peers.js';
import { clash, isCallError, isDown, missing, wrong } from '../common/problem.js';
import { like, today, zone } from '../common/zone.js';
import { jobCost, plannedMinutes } from '../core/cost.js';
import { type Machine, overlaps, plan } from '../core/schedule.js';
import { addDays, at, clock, dayName, isDay, MINUTE } from '../core/time.js';
import type { Hits, Id, Text } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/production.js';
import { Inspection, Ncr, Operation, type Priority, Routing, WorkCenter, WorkOrder } from './entities.js';
import { FloorService } from './floor.service.js';
import { actualCost, showInspection, showNcr, showOp, showOrder } from './views.js';

const PAGE = 25;
const OPEN = ['PLANNED', 'RELEASED', 'RUNNING', 'HOLD'] as const;
const target = (id: string) => `work-orders/${id}`;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Orders');
  constructor(
    private readonly db: DataSource,
    private readonly peers: Peers,
    private readonly floor: FloorService,
  ) {}

  async listWorkOrders({ q, status, page }: pb.WorkOrderQuery): Promise<pb.WorkOrderPage> {
    const find = this.db.manager.createQueryBuilder(WorkOrder, 'w').select('w.id');
    if (status === 'OPEN') find.andWhere('w.status IN (:...open)', { open: OPEN });
    else if (status === 'LATE') find.andWhere('w.status IN (:...open) AND w.due < :today', { open: OPEN, today: today() });
    else if (status) find.andWhere('w.status = :status', { status });
    if (q) find.andWhere(new Brackets((b) => b.where('w.number ILIKE :q', { q: like(q) }).orWhere('w.itemName ILIKE :q').orWhere('w.customer ILIKE :q').orWhere('w.sku ILIKE :q').orWhere('w.orderNumber ILIKE :q')));
    // What is still open comes by due day, what is done by the day it was done.
    if (status === 'DONE') find.orderBy('w.finishedAt', 'DESC');
    else if (status) find.orderBy('w.due').addOrderBy('w.number');
    else find.orderBy('w.createdAt', 'DESC');
    const [ids, total] = await find.take(PAGE).skip(page * PAGE).getManyAndCount();
    const counts = (await this.db.query('SELECT status AS label, count(*) AS value FROM work_order GROUP BY status')) as { label: string; value: number }[];
    const rows = await this.load(this.db.manager, ids.map((w) => w.id));
    return { orders: ids.flatMap((w) => rows.get(w.id) ?? []).map(showOrder), total, counts };
  }

  private async load(m: EntityManager, ids: string[]) {
    const rows = ids.length ? await m.find(WorkOrder, { where: { id: In(ids) }, relations: { operations: { center: true } } }) : [];
    return new Map(rows.map((w) => [w.id, w]));
  }
  async view(id: string): Promise<pb.WorkOrder> {
    const w = (await this.load(this.db.manager, [id])).get(id);
    if (!w) throw missing('work order');
    return showOrder(w);
  }

  async getWorkOrder({ id }: Id): Promise<pb.WorkOrderDetail> {
    const w = (await this.load(this.db.manager, [id])).get(id);
    if (!w) throw missing('work order');
    const [inspections, ncrs, needs] = await Promise.all([
      this.db.manager.find(Inspection, { where: { workOrderId: id }, relations: { workOrder: true }, order: { createdAt: 'DESC' } }),
      this.db.manager.find(Ncr, { where: { workOrderId: id }, relations: { workOrder: true }, order: { openedAt: 'DESC' } }),
      // The page is still useful when the supply service is away.
      this.peers.supply.getNeeds({ ref: w.number, sku: w.sku, qty: w.qty }).catch((e: unknown) => {
        if (isDown(e)) return { needs: [] };
        throw e;
      }),
    ]);
    return { order: showOrder(w), operations: [...w.operations].sort((a, b) => a.seq - b.seq).map((o) => showOp(o, w)), inspections: inspections.map(showInspection), ncrs: ncrs.map(showNcr), estimate: w.estimate, actual: actualCost(w), materials: needs.needs };
  }

  async listRoutings(): Promise<pb.RoutingList> {
    const rows = await this.db.manager.find(Routing, { order: { sku: 'ASC' } });
    return { routings: rows.map((r) => ({ sku: r.sku, name: r.name, steps: r.steps.map((s, i) => ({ seq: (i + 1) * 10, name: s.name, kind: s.kind, setupMinutes: s.setup, runMinutes: s.run })) })) };
  }

  /** The machines with the time that is taken already. */
  private async machines(tx: EntityManager, except?: string) {
    const centers = await tx.find(WorkCenter, { order: { position: 'ASC' } });
    const ops = await tx.find(Operation, { where: { status: Not('DONE'), ...(except && { id: Not(except) }) } });
    const byKind = new Map<string, Machine[]>();
    for (const c of centers) {
      const busy = ops.filter((o) => o.centerId === c.id).map((o) => ({ start: o.plannedStart.getTime(), end: Math.max(o.plannedEnd.getTime(), o.status === 'RUNNING' ? Date.now() : 0) }));
      byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), { id: c.id, busy }]);
    }
    return { centers, byKind };
  }

  async createWorkOrder(q: pb.CreateWorkOrderRequest): Promise<pb.WorkOrder> {
    if (q.lineId) {
      const same = await this.db.manager.findOneBy(WorkOrder, { lineId: q.lineId });
      if (same) return this.view(same.id);
    }
    if (!isDay(q.due) || q.due < today()) throw wrong('Pick today or a later day.', 'due');
    const needs = await this.peers.supply.getNeeds({ ref: '', sku: q.sku, qty: q.qty });
    const material = Math.round(needs.needs.reduce((sum, n) => sum + n.need * n.cost, 0));
    const id = await this.db.transaction(async (tx) => {
      const routing = await tx.findOneBy(Routing, { sku: q.sku });
      if (!routing) throw wrong('Pick a product from the list.', 'sku');
      // One plan at a time, or two orders could get the same free hour.
      await tx.query('SELECT pg_advisory_xact_lock(3)');
      const { centers, byKind } = await this.machines(tx);
      const minutes = routing.steps.map((s) => plannedMinutes(s.setup, s.run, q.qty));
      const placed = plan(routing.steps.map((s, i) => ({ kind: s.kind, length: minutes[i] * MINUTE })), byKind, Date.now() + 60 * MINUTE);
      const rate = new Map(centers.map((c) => [c.id, c.hourlyRate]));
      const w = await tx.save(
        tx.create(WorkOrder, {
          number: await nextNumber(tx, 'WO', 24001), sku: q.sku, itemName: routing.name, qty: q.qty, due: q.due, priority: q.priority as Priority, customer: q.customer, orderId: q.orderId, orderNumber: q.orderNumber, lineId: q.lineId,
          estimate: jobCost(material, placed.map((p, i) => ({ minutes: minutes[i], hourlyRate: rate.get(p.machine) ?? 0 }))),
        }),
      );
      await tx.insert(Operation, routing.steps.map((s, i) => ({ workOrderId: w.id, seq: (i + 1) * 10, name: s.name, centerId: placed[i].machine, qty: q.qty, setupMinutes: s.setup, runMinutes: s.run, plannedStart: new Date(placed[i].start), plannedEnd: new Date(placed[i].end) })));
      await log(tx, 'production', `Created ${w.number}`, `${q.qty} × ${routing.name}${q.customer ? ` for ${q.customer}` : ''}`, target(w.id));
      await this.tellSales(tx, w, 'PLANNED');
      return w.id;
    });
    const made = await this.view(id);
    await this.floor.tell('ORDER', `${made.number} created: ${made.qty} × ${made.itemName}`, null, id);
    return made;
  }

  async tellSales(tx: EntityManager, w: Pick<WorkOrder, 'id' | 'lineId' | 'number'>, status: string) {
    if (w.lineId) await noteWorkOrder(tx, { lineId: w.lineId, workOrderId: w.id, number: w.number, status });
  }

  async lock(tx: EntityManager, id: string) {
    const w = await tx.findOne(WorkOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!w) throw missing('work order');
    return w;
  }

  async moveWorkOrder({ id, action, reason }: pb.MoveRequest): Promise<pb.WorkOrder> {
    const undo: (() => Promise<unknown>)[] = [];
    let text = '';
    try {
      await this.db.transaction(async (tx) => {
        const w = await this.lock(tx, id);
        const first = await tx.findOne(Operation, { where: { workOrderId: id }, order: { seq: 'ASC' } });
        switch (action) {
          case 'RELEASE': {
            if (w.status !== 'PLANNED') throw clash('Only a planned work order can be released.');
            // If anything goes wrong from here on, the material goes back on the shelf.
            undo.push(() => this.peers.supply.release({ ref: w.number }));
            await this.peers.supply.reserve({ ref: w.number, sku: w.sku, qty: w.qty });
            await tx.update(WorkOrder, id, { status: 'RELEASED' });
            if (first) await tx.update(Operation, first.id, { status: 'READY' });
            text = `Released ${w.number}`;
            await log(tx, 'production', text, 'Material is reserved', target(id));
            break;
          }
          case 'HOLD': {
            if (!['RELEASED', 'RUNNING'].includes(w.status)) throw clash('Only released or running work can wait.');
            if (!reason) throw wrong('Say what it waits for.', 'reason');
            if (await tx.existsBy(Operation, { workOrderId: id, status: 'RUNNING' })) throw clash('A machine is working on it. Finish that step first.');
            await tx.update(WorkOrder, id, { status: 'HOLD', holdReason: reason });
            await tx.update(Operation, { workOrderId: id, status: 'READY' }, { status: 'WAITING' });
            text = `${w.number} waits`;
            await log(tx, 'production', `Put ${w.number} on hold`, reason, target(id));
            await this.tellSales(tx, w, 'HOLD');
            break;
          }
          case 'RESUME': {
            if (w.status !== 'HOLD') throw clash('This work order is not on hold.');
            if (await tx.existsBy(Ncr, { workOrderId: id, status: 'OPEN', severity: 'MAJOR' })) throw clash('Decide about the open quality report first.');
            await tx.update(WorkOrder, id, { status: w.startedAt ? 'RUNNING' : 'RELEASED', holdReason: null });
            const next = await tx.findOne(Operation, { where: { workOrderId: id, status: 'WAITING' }, order: { seq: 'ASC' } });
            if (next) await tx.update(Operation, next.id, { status: 'READY' });
            text = `${w.number} goes on`;
            await log(tx, 'production', `Resumed ${w.number}`, w.holdReason ?? '', target(id));
            await this.tellSales(tx, w, w.startedAt ? 'RUNNING' : 'PLANNED');
            break;
          }
          case 'CANCEL': {
            if (!['PLANNED', 'RELEASED', 'HOLD'].includes(w.status) || w.startedAt) throw clash('Work that has begun can no longer be cancelled.');
            await tx.update(WorkOrder, id, { status: 'CANCELLED', holdReason: null, finishedAt: new Date(), lineId: null });
            await tx.delete(Operation, { workOrderId: id });
            await this.peers.supply.release({ ref: w.number });
            text = `${w.number} cancelled`;
            await log(tx, 'production', `Cancelled ${w.number}`, reason, target(id));
            await tx.delete(Inspection, { workOrderId: id, status: 'PENDING' });
            await this.tellSales(tx, w, 'CANCELLED');
            break;
          }
          default:
            throw wrong('This cannot be done with a work order.');
        }
      });
    } catch (error) {
      // "Not enough material" means that nothing was reserved. In every other case we make sure.
      if (!isCallError(error) || isDown(error)) for (const step of undo) await step().catch((e: unknown) => this.logger.error(`Could not undo: ${String(e)}`));
      throw error;
    }
    await this.floor.tell('ORDER', text, null, id);
    return this.view(id);
  }

  private async op(tx: EntityManager, id: string) {
    const found = await tx.findOneBy(Operation, { id });
    if (!found) throw missing('step');
    // Always the order first, then the step, so two people never wait for each other.
    const w = await this.lock(tx, found.workOrderId);
    const op = await tx.findOne(Operation, { where: { id }, relations: { center: true } });
    if (!op) throw missing('step');
    return { w, op };
  }
  private async viewOp(id: string) {
    const op = await this.db.manager.findOne(Operation, { where: { id }, relations: { center: true, workOrder: true } });
    if (!op) throw missing('step');
    return showOp(op);
  }

  async startOperation({ id }: Id): Promise<pb.Operation> {
    const { center, text, workOrderId } = await this.db.transaction(async (tx) => {
      const { w, op } = await this.op(tx, id);
      if (op.status !== 'READY') throw clash(op.status === 'WAITING' ? 'The step before this one is not finished.' : 'This step has begun already.');
      const c = await tx.findOne(WorkCenter, { where: { id: op.centerId }, lock: { mode: 'pessimistic_write' } });
      if (c?.state === 'DOWN') throw clash(`${c.name} is stopped: ${c.stateNote ?? 'no reason given'}.`);
      const other = await tx.findOne(Operation, { where: { centerId: op.centerId, status: 'RUNNING' }, relations: { workOrder: true } });
      if (other) throw clash(`${op.center.name} still works on ${other.workOrder.number}.`);
      const now = new Date();
      if (!w.startedAt) {
        // Hands out the material. A second call gives the same answer, so trying again is safe.
        const { cost } = await this.peers.supply.issue({ ref: w.number });
        await tx.update(WorkOrder, w.id, { status: 'RUNNING', startedAt: now, material: cost });
        await this.inspection(tx, w, 'FIRST_ARTICLE');
        await this.tellSales(tx, w, 'RUNNING');
      }
      await tx.update(Operation, id, { status: 'RUNNING', startedAt: now, loggedAt: now, operator: call().actor, plannedStart: now, plannedEnd: new Date(now.getTime() + plannedMinutes(op.setupMinutes, op.runMinutes, op.qty) * MINUTE) });
      await this.floor.setState(tx, op.centerId, op.setupMinutes ? 'SETUP' : 'RUNNING');
      await log(tx, 'floor', `Started "${op.name}"`, `${w.number} on ${op.center.name}`, target(w.id));
      return { center: op.centerId, text: `${op.center.name} started ${w.number}: ${op.name}`, workOrderId: w.id };
    });
    await this.floor.tell('STATE', text, center, workOrderId);
    return this.viewOp(id);
  }

  async inspection(tx: EntityManager, w: Pick<WorkOrder, 'id' | 'sku'>, kind: Inspection['kind']) {
    const routing = await tx.findOneBy(Routing, { sku: w.sku });
    await tx.insert(Inspection, { number: await nextNumber(tx, 'IN', 2001), workOrderId: w.id, kind, measures: routing?.measures ?? [] });
  }

  async reportOperation({ id, good, scrap, finish }: pb.ReportRequest, quiet = false): Promise<pb.Operation> {
    const { center, text, workOrderId } = await this.db.transaction(async (tx) => {
      const { w, op } = await this.op(tx, id);
      if (op.status !== 'RUNNING') throw clash('Start this step first.');
      if (good + scrap === 0 && !finish) throw wrong('Enter how many parts you made.', 'good');
      if (op.good + op.scrap + good + scrap > op.qty) throw wrong(`Only ${op.qty - op.good - op.scrap} parts are left in this step.`, 'good');
      const done = finish || op.good + op.scrap + good + scrap === op.qty;
      if (done && op.good + good === 0) throw wrong('Without a single good part this step can not be finished. Put the order on hold instead.', 'good');
      await this.floor.credit(tx, op, { good, scrap });
      const next = done ? await tx.findOne(Operation, { where: { workOrderId: w.id, status: 'WAITING' }, order: { seq: 'ASC' } }) : null;
      const now = new Date();
      await tx.update(Operation, id, { good: op.good + good, scrap: op.scrap + scrap, loggedAt: op.loggedAt, ...(done && { status: 'DONE', finishedAt: now, plannedEnd: now }) });
      await tx.update(WorkOrder, w.id, { scrap: w.scrap + scrap, ...(done && !next && { good: op.good + good }) });
      const c = await tx.findOneBy(WorkCenter, { id: op.centerId });
      if (done) {
        if (c?.state !== 'DOWN') await this.floor.setState(tx, op.centerId, 'IDLE');
        // What is good here is what the next step gets.
        if (next) await tx.update(Operation, next.id, { status: 'READY', qty: op.good + good });
        else await this.inspection(tx, w, 'FINAL');
        await log(tx, 'floor', `Finished "${op.name}"`, `${w.number}: ${op.good + good} good, ${op.scrap + scrap} scrap`, target(w.id));
      } else {
        if (c?.state === 'SETUP') await this.floor.setState(tx, op.centerId, 'RUNNING');
        if (!quiet) await log(tx, 'floor', `Reported ${good} good, ${scrap} scrap`, `${w.number}, "${op.name}"`, target(w.id));
      }
      const parts = done ? `finished "${op.name}"` : scrap && !good ? `scrapped ${scrap}` : `made ${op.good + good} of ${op.qty}`;
      return { center: op.centerId, text: `${op.center.name} ${parts} for ${w.number}`, workOrderId: w.id };
    });
    await this.floor.tell('PART', text, center, workOrderId);
    return this.viewOp(id);
  }

  async getSchedule({ from, days }: pb.ScheduleQuery): Promise<pb.Schedule> {
    const start = isDay(from) ? from : today();
    const end = addDays(start, days || 7);
    const [centers, operations] = await Promise.all([
      this.floor.centers(),
      this.db.manager
        .createQueryBuilder(Operation, 'o')
        .innerJoinAndSelect('o.workOrder', 'w')
        .innerJoinAndSelect('o.center', 'c')
        .where('coalesce(o.startedAt, o.plannedStart) < :end AND coalesce(o.finishedAt, o.plannedEnd) > :start', { start: at(start, 0, zone()), end: at(end, 0, zone()) })
        .orderBy('o.plannedStart')
        .getMany(),
    ]);
    return { from: start, to: end, centers, operations: operations.map((o) => showOp(o)) };
  }

  async moveOperation({ id, centerId, start }: pb.MoveOperationRequest): Promise<pb.Operation> {
    const { text, workOrderId } = await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(3)');
      const { w, op } = await this.op(tx, id);
      if (!['WAITING', 'READY'].includes(op.status)) throw clash('This step has begun already, so it stays where it is.');
      const { centers, byKind } = await this.machines(tx, id);
      const to = centers.find((c) => c.id === centerId);
      if (!to) throw missing('machine');
      if (to.kind !== op.center.kind) throw wrong(`${to.name} can not do "${op.name}".`);
      const slot = { start: new Date(start).getTime(), end: 0 };
      slot.end = slot.start + plannedMinutes(op.setupMinutes, op.runMinutes, op.qty) * MINUTE;
      if (slot.start < Date.now() - 5 * MINUTE) throw wrong('That time has passed already.');
      const steps = await tx.find(Operation, { where: { workOrderId: w.id }, order: { seq: 'ASC' } });
      const before = steps.filter((s) => s.seq < op.seq).at(-1);
      if (before && before.status !== 'DONE' && before.plannedEnd.getTime() > slot.start) throw wrong(`"${before.name}" ends ${dayName(before.plannedEnd, zone())} at ${clock(before.plannedEnd, zone())}. Pick a later time.`);
      const busy = await tx.find(Operation, { where: { centerId, status: Not('DONE'), id: Not(id) }, relations: { workOrder: true } });
      const inTheWay = busy.find((b) => overlaps(slot, { start: b.plannedStart.getTime(), end: b.plannedEnd.getTime() }));
      if (inTheWay) throw clash(`${to.name} works on ${inTheWay.workOrder.number} then. Pick a free time.`);
      await tx.update(Operation, id, { centerId, plannedStart: new Date(slot.start), plannedEnd: new Date(slot.end) });
      // The later steps of the same order move along when they no longer fit.
      let free = slot.end;
      for (const s of steps.filter((x) => x.seq > op.seq)) {
        if (s.plannedStart.getTime() < free) {
          const kind = centers.find((c) => c.id === s.centerId)?.kind ?? '';
          const own = (byKind.get(kind) ?? []).map((m) => ({ ...m, busy: m.busy.filter((b) => !(m.id === s.centerId && b.start === s.plannedStart.getTime())) }));
          const [place] = plan([{ kind, length: s.plannedEnd.getTime() - s.plannedStart.getTime() }], new Map([[kind, own]]), free);
          await tx.update(Operation, s.id, { centerId: place.machine, plannedStart: new Date(place.start), plannedEnd: new Date(place.end) });
          free = place.end;
        } else free = s.plannedEnd.getTime();
      }
      const when = `${to.name}, ${dayName(new Date(slot.start), zone())} at ${clock(new Date(slot.start), zone())}`;
      await log(tx, 'production', `Moved "${op.name}"`, `${w.number} to ${when}`, target(w.id));
      return { text: `${w.number}: "${op.name}" moved to ${when}`, workOrderId: w.id };
    });
    await this.floor.tell('ORDER', text, centerId, workOrderId);
    return this.viewOp(id);
  }

  async search({ text }: Text): Promise<Hits> {
    const rows = await this.db.manager
      .createQueryBuilder(WorkOrder, 'w')
      .where('w.number ILIKE :q OR w.itemName ILIKE :q OR w.customer ILIKE :q', { q: like(text) })
      .orderBy('w.finishedAt', 'DESC', 'NULLS FIRST')
      .addOrderBy('w.createdAt', 'DESC')
      .take(6)
      .getMany();
    const centers = await this.db.manager.createQueryBuilder(WorkCenter, 'c').where('c.name ILIKE :q OR c.code ILIKE :q', { q: like(text) }).take(4).getMany();
    return { hits: [...rows.map((w) => ({ kind: 'work-order', id: w.id, title: `${w.number} ${w.itemName}`, note: `${w.status === 'HOLD' ? 'on hold' : w.status.toLowerCase()}, due ${w.due}` })), ...centers.map((c) => ({ kind: 'work-center', id: c.id, title: `${c.code} ${c.name}`, note: c.state.toLowerCase() }))] };
  }

  /** Steps that should have begun move along with the clock. */
  async open() {
    return this.db.manager.find(Operation, { where: { finishedAt: IsNull(), status: Not('DONE') } });
  }
}
