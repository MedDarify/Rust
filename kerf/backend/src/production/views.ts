import { iso, isoOr } from '../common/database.js';
import { jobCost, plannedMinutes } from '../core/cost.js';
import { MINUTE } from '../core/time.js';
import { zone } from '../common/zone.js';
import { dayOf } from '../core/time.js';
import type * as pb from '../gen/kerf/production.js';
import type { Inspection, Ncr, Operation, Ticket, WorkCenter, WorkOrder } from './entities.js';

/** Minutes a step took so far. */
export const spent = (o: Operation, now = Date.now()) => (o.startedAt ? ((o.finishedAt?.getTime() ?? now) - o.startedAt.getTime()) / MINUTE : 0);
export const actualCost = (w: WorkOrder) => jobCost(w.material, w.operations.map((o) => ({ minutes: spent(o), hourlyRate: o.center.hourlyRate })));

/** Needs the operations with their machines. */
export function showOrder(w: WorkOrder): pb.WorkOrder {
  const ops = [...w.operations].sort((a, b) => a.seq - b.seq);
  const next = ops.find((o) => o.status !== 'DONE');
  const open = !['DONE', 'CANCELLED'].includes(w.status);
  const end = ops.at(-1)?.plannedEnd ?? null;
  const today = dayOf(new Date(), zone());
  return {
    id: w.id, number: w.number, sku: w.sku, itemName: w.itemName, qty: w.qty, good: w.good, scrap: w.scrap, status: w.status, priority: w.priority, due: w.due,
    createdAt: iso(w.createdAt), finishedAt: isoOr(w.finishedAt), customer: w.customer, orderId: w.orderId, orderNumber: w.orderNumber,
    atOperation: open ? (next?.name ?? 'Final inspection') : null, atCenter: open ? (next?.center?.name ?? null) : null,
    steps: ops.length, stepsDone: ops.filter((o) => o.status === 'DONE').length, plannedEnd: open ? isoOr(end) : null, holdReason: w.holdReason,
    late: open ? w.due < today || Boolean(end && dayOf(end, zone()) > w.due) : Boolean(w.finishedAt && dayOf(w.finishedAt, zone()) > w.due),
  };
}

/** Needs the work order and the machine. */
export const showOp = (o: Operation, w: WorkOrder = o.workOrder): pb.Operation => ({
  id: o.id, workOrderId: w.id, number: w.number, itemName: w.itemName, priority: w.priority, due: w.due, seq: o.seq, name: o.name, centerId: o.centerId, centerName: o.center.name, status: o.status,
  qty: o.qty, good: o.good, scrap: o.scrap, setupMinutes: o.setupMinutes, runMinutes: o.runMinutes, plannedMinutes: plannedMinutes(o.setupMinutes, o.runMinutes, o.qty), actualMinutes: Math.round(spent(o)),
  plannedStart: iso(o.plannedStart), plannedEnd: iso(o.plannedEnd), startedAt: isoOr(o.startedAt), finishedAt: isoOr(o.finishedAt), operator: o.operator,
});

export const showCenter = (c: WorkCenter, job: Operation | undefined, oee: number): pb.WorkCenter => ({
  id: c.id, code: c.code, name: c.name, kind: c.kind, state: c.state, stateSince: iso(c.stateSince), stateNote: c.stateNote, hourlyRate: c.hourlyRate, capacityMinutes: c.capacityMinutes, x: c.x, y: c.y, oee,
  job: job && { operationId: job.id, workOrderId: job.workOrderId, number: job.workOrder.number, itemName: job.workOrder.itemName, operation: job.name, qty: job.qty, good: job.good, scrap: job.scrap, operator: job.operator ?? '' },
});

export const showInspection = (i: Inspection): pb.Inspection => ({ id: i.id, number: i.number, workOrderId: i.workOrderId, workOrder: i.workOrder.number, itemName: i.workOrder.itemName, kind: i.kind, status: i.status, measures: i.measures, inspector: i.inspector, createdAt: iso(i.createdAt), doneAt: isoOr(i.doneAt) });
export const showNcr = (n: Ncr): pb.Ncr => ({ id: n.id, number: n.number, workOrderId: n.workOrderId, workOrder: n.workOrder.number, itemName: n.workOrder.itemName, title: n.title, detail: n.detail, qty: n.qty, severity: n.severity, status: n.status, disposition: n.disposition, openedBy: n.openedBy, openedAt: iso(n.openedAt), closedAt: isoOr(n.closedAt) });
export const showTicket = (t: Ticket): pb.Ticket => ({ id: t.id, number: t.number, centerId: t.centerId, centerName: t.center.name, title: t.title, detail: t.detail, severity: t.severity, status: t.status, openedBy: t.openedBy, openedAt: iso(t.openedAt), closedAt: isoOr(t.closedAt) });
