import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource, Not } from 'typeorm';
import { inCall, nobody } from '../common/context.js';
import { hash } from '../core/random.js';
import { roll } from '../core/schedule.js';
import { MINUTE } from '../core/time.js';
import { OPERATORS } from '../demo/company.js';
import { Operation, WorkCenter } from './entities.js';
import { FloorService } from './floor.service.js';
import { OrdersService } from './orders.service.js';

/** Keeps the plan in step with the clock. In the sample company it also plays the people at the machines. */
@Injectable()
export class PulseService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Pulse');
  private timers: NodeJS.Timeout[] = [];
  private busy = false;
  constructor(
    private readonly db: DataSource,
    private readonly floor: FloorService,
    private readonly orders: OrdersService,
  ) {}

  onApplicationBootstrap() {
    const every = (ms: number, work: () => Promise<void>) =>
      this.timers.push(
        setInterval(() => {
          if (this.busy) return;
          this.busy = true;
          void work()
            .catch((e: unknown) => this.logger.warn(e instanceof Error ? e.message : String(e)))
            .finally(() => (this.busy = false));
        }, ms),
      );
    every(MINUTE, () => this.tidy());
    if (process.env.SIMULATE === 'true') every(6000, () => this.play());
  }
  onApplicationShutdown() {
    this.timers.forEach(clearInterval);
  }

  async tidy() {
    await this.db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(3)');
      const ops = await this.orders.open();
      const moved = roll(ops.map((o) => ({ id: o.id, machine: o.centerId, job: o.workOrderId, seq: o.seq, start: o.plannedStart.getTime(), end: o.plannedEnd.getTime(), running: o.status === 'RUNNING' })), Date.now());
      for (const m of moved) await tx.update(Operation, { id: m.id, status: Not('DONE') }, { plannedStart: new Date(m.start), plannedEnd: new Date(m.end) });
    });
    // The setup is over: the machine makes parts.
    for (const c of await this.db.manager.findBy(WorkCenter, { state: 'SETUP' })) {
      const op = await this.db.manager.findOneBy(Operation, { centerId: c.id, status: 'RUNNING' });
      if (!op?.startedAt || op.startedAt.getTime() + op.setupMinutes * MINUTE > Date.now()) continue;
      await this.floor.setState(this.db.manager, c.id, 'RUNNING');
      await this.floor.tell('STATE', `${c.name} is set up and makes parts`, c.id, op.workOrderId);
    }
  }

  /** Parts come off the machines at the planned speed, and a free machine takes the next job. */
  async play() {
    const centers = await this.db.manager.find(WorkCenter, { where: { state: Not('DOWN') } });
    const ops = await this.db.manager.find(Operation, { where: { status: Not('DONE') }, order: { plannedStart: 'ASC' } });
    for (const c of centers) {
      const op = ops.find((o) => o.centerId === c.id && o.status === 'RUNNING');
      if (op?.startedAt) {
        const minutes = (Date.now() - op.startedAt.getTime()) / MINUTE - op.setupMinutes;
        const made = op.good + op.scrap;
        const due = Math.min(op.qty, Math.floor(minutes / op.runMinutes)) - made;
        if (due <= 0) continue;
        // About one part in sixty is bad, and never the last one.
        const scrap = due === 1 && made + 1 < op.qty && hash(`${op.id}:${made}`) % 60 === 0 ? 1 : 0;
        await inCall(nobody(op.operator ?? 'Kerf'), () => this.orders.reportOperation({ id: op.id, good: due - scrap, scrap, finish: false }, true));
      } else if (!op && Date.now() - c.stateSince.getTime() > 3 * MINUTE) {
        const next = ops.find((o) => o.centerId === c.id && o.status === 'READY' && o.plannedStart.getTime() <= Date.now() + 2 * MINUTE);
        if (next) await inCall(nobody(OPERATORS[c.position % OPERATORS.length]), () => this.orders.startOperation({ id: next.id }));
      }
    }
  }
}
