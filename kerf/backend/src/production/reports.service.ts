import { Injectable } from '@nestjs/common';
import { DataSource, In, IsNull, MoreThan, Not } from 'typeorm';
import { bucket, daysAgo, today, zone } from '../common/zone.js';
import { addMoney, NO_MONEY } from '../core/cost.js';
import { add, EMPTY, oee, type Shift } from '../core/oee.js';
import { addDays, DAY, dayOf, weekday } from '../core/time.js';
import type { Point, Range } from '../gen/kerf/common.js';
import type * as pb from '../gen/kerf/production.js';
import { Downtime, Inspection, Ncr, ShiftLog, Ticket, WorkCenter, WorkOrder } from './entities.js';
import { actualCost, showOrder } from './views.js';

const HOURS = 60;

@Injectable()
export class ReportsService {
  constructor(private readonly db: DataSource) {}

  /** Orders that were done in a stretch of days, with everything their costs need. */
  private finished(from: string, to = addDays(today(), 1)) {
    return this.db.manager
      .createQueryBuilder(WorkOrder, 'w')
      .innerJoinAndSelect('w.operations', 'o')
      .innerJoinAndSelect('o.center', 'c')
      .where(`w.status = 'DONE' AND (w.finishedAt AT TIME ZONE :tz)::date >= :from AND (w.finishedAt AT TIME ZONE :tz)::date < :to`, { tz: zone(), from, to })
      .orderBy('w.finishedAt', 'DESC')
      .getMany();
  }

  async getCosts({ days }: pb.CostQuery): Promise<pb.CostList> {
    const running = await this.db.manager.find(WorkOrder, { where: { status: In(['RUNNING', 'HOLD']), startedAt: Not(IsNull()) }, relations: { operations: { center: true } } });
    const jobs = [...running, ...(await this.finished(daysAgo(days)))];
    return { jobs: jobs.map((w) => ({ workOrderId: w.id, number: w.number, itemName: w.itemName, customer: w.customer, qty: w.status === 'DONE' ? w.good : w.qty, status: w.status, lineId: w.lineId, estimate: w.estimate, actual: actualCost(w), finishedAt: w.finishedAt?.toISOString() })) };
  }

  async getSummary(): Promise<pb.ProductionSummary> {
    const m = this.db.manager;
    const week = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13));
    const [open, centers, ncrs, inspections, tickets, logs, done, started, finished] = await Promise.all([
      m.find(WorkOrder, { where: { status: In(['PLANNED', 'RELEASED', 'RUNNING', 'HOLD']) }, relations: { operations: { center: true } } }),
      m.find(WorkCenter),
      m.countBy(Ncr, { status: 'OPEN' }),
      m.countBy(Inspection, { status: 'PENDING' }),
      m.countBy(Ticket, { status: Not('DONE') }),
      m.findBy(ShiftLog, { day: MoreThan(daysAgo(7)) }),
      this.finished(daysAgo(30)),
      this.perDay('started_at', week),
      this.perDay('finished_at', week),
    ]);
    const parts = logs.filter((l) => l.day === today()).reduce((sum, l) => sum + l.good, 0);
    return {
      openOrders: open.length, lateOrders: open.filter((w) => showOrder(w).late).length, running: centers.filter((c) => c.state === 'RUNNING' || c.state === 'SETUP').length, centers: centers.length, down: centers.filter((c) => c.state === 'DOWN').length,
      partsToday: Math.round(parts), openNcrs: ncrs, pendingInspections: inspections, openTickets: tickets, onTime: onTime(done), oee: { day: today(), ...oee(logs.reduce<Shift>((all, one) => add(all, one), EMPTY)) }, started, finished,
      costMix: done.map(actualCost).reduce(addMoney, NO_MONEY),
    };
  }
  private async perDay(column: 'started_at' | 'finished_at', days: string[]): Promise<Point[]> {
    const rows = (await this.db.query(`SELECT to_char(${column} AT TIME ZONE $1, 'YYYY-MM-DD') AS label, count(*) AS value FROM work_order WHERE status <> 'CANCELLED' AND ${column} > $2 GROUP BY 1`, [zone(), days[0]])) as Point[];
    return days.map((label) => ({ label, value: rows.find((r) => r.label === label)?.value ?? 0 }));
  }

  async getAnalytics({ days }: Range): Promise<pb.ProductionAnalytics> {
    const m = this.db.manager;
    const from = daysAgo(days - 1);
    const before = daysAgo(2 * days - 1);
    const [logs, centers, stops, now, then, ncrs] = await Promise.all([
      m.findBy(ShiftLog, { day: MoreThan(addDays(before, -1)) }),
      m.find(WorkCenter, { order: { position: 'ASC' } }),
      m.findBy(Downtime, { from: MoreThan(new Date(Date.now() - days * DAY)) }),
      this.finished(from),
      this.finished(before, from),
      m.findBy(Ncr, { openedAt: MoreThan(new Date(Date.now() - days * DAY)) }),
    ]);
    const current = logs.filter((l) => l.day >= from);
    const past = logs.filter((l) => l.day < from);
    /** Weeks begin on Monday and carry the name of that day. */
    const key = (day: string) => (bucket(days) === 'day' ? day : addDays(day, -((weekday(day) + 6) % 7)));
    const labels = [...new Set(Array.from({ length: days }, (_, i) => key(addDays(from, i))))];
    const group = <T>(rows: readonly T[], of: (row: T) => string) => Map.groupBy(rows, of);
    const byDay = group(current, (l) => key(l.day));
    const doneOn = group(now, (w) => key(dayOf(w.finishedAt ?? new Date(), zone())));
    const sum = (rows: readonly Shift[] | undefined) => (rows ?? []).reduce<Shift>((all, one) => add(all, one), EMPTY);
    const reasons = group(stops, (d) => d.reason);
    const products = group(now, (w) => w.itemName);
    return {
      oee: labels.map((day) => ({ day, ...oee(sum(byDay.get(day))) })),
      centers: centers.map((c) => {
        const s = sum(current.filter((l) => l.centerId === c.id));
        const running = (s.run + s.setup) / HOURS;
        const down = s.down / HOURS;
        return { name: c.name, running, down, idle: Math.max(0, (days * c.capacityMinutes) / HOURS - running - down), oee: oee(s).oee };
      }),
      downtime: [...reasons].map(([label, rows]) => ({ label, value: rows.reduce((t, d) => t + ((d.to?.getTime() ?? Date.now()) - d.from.getTime()) / 3_600_000, 0) })).sort((a, b) => b.value - a.value),
      output: labels.map((label) => ({ label, good: (doneOn.get(label) ?? []).reduce((t, w) => t + w.good, 0), scrap: (doneOn.get(label) ?? []).reduce((t, w) => t + w.scrap, 0) })),
      defects: [...group(ncrs, (n) => n.title)].map(([label, rows]) => ({ label, value: rows.length })).sort((a, b) => b.value - a.value).slice(0, 6),
      products: [...products].map(([name, rows]) => {
        const good = rows.reduce((t, w) => t + w.good, 0) || 1;
        return { name, estimate: Math.round(rows.reduce((t, w) => t + w.estimate.total, 0) / good), actual: Math.round(rows.reduce((t, w) => t + actualCost(w).total, 0) / good) };
      }).sort((a, b) => b.actual / b.estimate - a.actual / a.estimate),
      onTime: onTime(now), onTimeBefore: onTime(then), leadDays: leadDays(now), leadDaysBefore: leadDays(then), scrapRate: scrapRate(now), scrapRateBefore: scrapRate(then), oeeNow: oee(sum(current)).oee, oeeBefore: oee(sum(past)).oee,
    };
  }

}

const onTime = (orders: WorkOrder[]) => (orders.length ? orders.filter((w) => w.finishedAt && dayOf(w.finishedAt, zone()) <= w.due).length / orders.length : 0);
const leadDays = (orders: WorkOrder[]) => (orders.length ? orders.reduce((t, w) => t + ((w.finishedAt?.getTime() ?? 0) - w.createdAt.getTime()) / DAY, 0) / orders.length : 0);
const scrapRate = (orders: WorkOrder[]) => {
  const scrap = orders.reduce((t, w) => t + w.scrap, 0);
  const all = scrap + orders.reduce((t, w) => t + w.good, 0);
  return all ? scrap / all : 0;
};
