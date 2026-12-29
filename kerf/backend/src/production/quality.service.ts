import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { call } from '../common/context.js';
import { nextNumber } from '../common/counter.js';
import { log } from '../common/outbox.js';
import { Peers } from '../common/peers.js';
import { clash, missing, wrong } from '../common/problem.js';
import { inside, verdict } from '../core/quality.js';
import type * as pb from '../gen/kerf/production.js';
import { type Disposition, Inspection, Ncr, Operation, WorkOrder } from './entities.js';
import { FloorService } from './floor.service.js';
import { OrdersService } from './orders.service.js';
import { showInspection, showNcr } from './views.js';

const target = (id: string) => `work-orders/${id}`;

@Injectable()
export class QualityService {
  constructor(
    private readonly db: DataSource,
    private readonly peers: Peers,
    private readonly orders: OrdersService,
    private readonly floor: FloorService,
  ) {}

  async listInspections({ status }: pb.InspectionQuery): Promise<pb.InspectionList> {
    const rows = await this.db.manager.find(Inspection, { where: status ? { status: status as Inspection['status'] } : {}, relations: { workOrder: true }, order: status === 'PENDING' ? { createdAt: 'ASC' } : { createdAt: 'DESC' }, take: 80 });
    return { inspections: rows.map(showInspection) };
  }

  /** The last step of a job: the parts go on the shelf and sales hears about it. */
  private async complete(tx: EntityManager, w: WorkOrder) {
    await this.peers.supply.produce({ ref: w.number, sku: w.sku, qty: w.good });
    await tx.update(WorkOrder, w.id, { status: 'DONE', finishedAt: new Date(), holdReason: null });
    await log(tx, 'production', `Finished ${w.number}`, `${w.good} × ${w.itemName} are in stock`, target(w.id));
    // Nobody measures a first part any more once the order is finished.
    await tx.delete(Inspection, { workOrderId: w.id, status: 'PENDING' });
    await this.orders.tellSales(tx, w, 'DONE');
  }

  async recordInspection({ id, values }: pb.RecordInspectionRequest): Promise<pb.Inspection> {
    const { text, workOrderId } = await this.db.transaction(async (tx) => {
      const found = await tx.findOneBy(Inspection, { id });
      if (!found) throw missing('inspection');
      const w = await this.orders.lock(tx, found.workOrderId);
      const i = await tx.findOneByOrFail(Inspection, { id });
      if (i.status !== 'PENDING') throw clash('This inspection is done already.');
      if (values.length !== i.measures.length) throw wrong('Enter a value for every measurement.');
      const measures = i.measures.map((m, k) => ({ ...m, value: values[k] }));
      const status = verdict(measures);
      await tx.update(Inspection, id, { measures, status, inspector: call().actor, doneAt: new Date() });
      await log(tx, 'quality', `${i.number} ${status === 'PASSED' ? 'passed' : 'failed'}`, `${w.number} ${w.itemName}`, target(w.id));
      if (status === 'FAILED') {
        const bad = measures.filter((m) => !inside(m));
        await this.report(tx, w, { title: `${bad[0].name} out of tolerance`, detail: bad.map((m) => `${m.name}: ${m.value} ${m.unit}, allowed ${m.nominal} ± ${m.tolerance}`).join('. '), qty: i.kind === 'FINAL' ? w.good : 1, severity: i.kind === 'FINAL' ? 'MAJOR' : 'MINOR' });
        if (i.kind === 'FINAL') {
          await tx.update(WorkOrder, w.id, { status: 'HOLD', holdReason: `${i.number} failed` });
          await this.orders.tellSales(tx, w, 'HOLD');
        }
      } else if (i.kind === 'FINAL') await this.complete(tx, w);
      return { text: `${i.number} for ${w.number} ${status === 'PASSED' ? 'passed' : 'failed'}`, workOrderId: w.id };
    });
    await this.floor.tell('QUALITY', text, null, workOrderId);
    return showInspection(await this.db.manager.findOneOrFail(Inspection, { where: { id }, relations: { workOrder: true } }));
  }

  private async report(tx: EntityManager, w: WorkOrder, n: { title: string; detail: string; qty: number; severity: string }) {
    const ncr = await tx.save(tx.create(Ncr, { ...n, severity: n.severity as Ncr['severity'], number: await nextNumber(tx, 'NCR', 301), workOrderId: w.id, openedBy: call().actor }));
    await log(tx, 'quality', `Opened ${ncr.number}`, `${w.number}: ${n.title}`, target(w.id));
    return ncr;
  }
  private async ncr(id: string) {
    return showNcr(await this.db.manager.findOneOrFail(Ncr, { where: { id }, relations: { workOrder: true } }));
  }
  async listNcrs({ status }: pb.NcrQuery): Promise<pb.NcrList> {
    const rows = await this.db.manager.find(Ncr, { where: status ? { status: status as Ncr['status'] } : {}, relations: { workOrder: true }, order: { openedAt: 'DESC' }, take: 100 });
    return { ncrs: rows.map(showNcr) };
  }
  async openNcr(q: pb.OpenNcrRequest): Promise<pb.Ncr> {
    const { id, number, workOrder } = await this.db.transaction(async (tx) => {
      const w = await this.orders.lock(tx, q.workOrderId);
      if (q.qty > w.qty) throw wrong(`The order has only ${w.qty} parts.`, 'qty');
      const made = await this.report(tx, w, q);
      return { id: made.id, number: made.number, workOrder: w.number };
    });
    await this.floor.tell('QUALITY', `${number} for ${workOrder}: ${q.title}`, null, q.workOrderId);
    return this.ncr(id);
  }

  async closeNcr({ id, disposition }: pb.CloseNcrRequest): Promise<pb.Ncr> {
    await this.db.transaction(async (tx) => {
      const found = await tx.findOneBy(Ncr, { id });
      if (!found) throw missing('report');
      const w = await this.orders.lock(tx, found.workOrderId);
      const n = await tx.findOneByOrFail(Ncr, { id });
      if (n.status === 'CLOSED') throw clash('This report is closed already.');
      await tx.update(Ncr, id, { status: 'CLOSED', disposition: disposition as Disposition, closedAt: new Date() });
      await log(tx, 'quality', `Closed ${n.number}`, disposition.toLowerCase().replaceAll('_', ' '), target(w.id));
      // A failed last inspection keeps the whole order waiting for this answer.
      const stuck = w.status === 'HOLD' && n.severity === 'MAJOR' && !(await tx.existsBy(Operation, [{ workOrderId: w.id, status: 'WAITING' }, { workOrderId: w.id, status: 'READY' }, { workOrderId: w.id, status: 'RUNNING' }]));
      if (!stuck || (await tx.existsBy(Ncr, { workOrderId: w.id, status: 'OPEN', severity: 'MAJOR' }))) return;
      const good = disposition === 'SCRAP' || disposition === 'RETURN' ? w.good - n.qty : w.good;
      if (good <= 0) {
        await tx.update(WorkOrder, w.id, { status: 'CANCELLED', good: 0, scrap: w.scrap + w.good, finishedAt: new Date(), holdReason: null, lineId: null });
        await this.orders.tellSales(tx, w, 'CANCELLED');
        await log(tx, 'production', `${w.number} is lost`, 'Every part was scrapped', target(w.id));
      } else if (disposition === 'USE_AS_IS') await this.complete(tx, w);
      else {
        await tx.update(WorkOrder, w.id, { status: 'RUNNING', good, scrap: w.scrap + w.good - good, holdReason: null });
        await this.orders.inspection(tx, w, 'FINAL');
        await this.orders.tellSales(tx, w, 'RUNNING');
      }
    });
    const n = await this.ncr(id);
    await this.floor.tell('QUALITY', `${n.number} closed`, null, n.workOrderId);
    return n;
  }
}
