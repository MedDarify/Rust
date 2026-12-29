import { Injectable, Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Column, CreateDateColumn, DataSource, Entity, type EntityManager, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { WorkOrderNote } from '../gen/kerf/sales.js';
import { call, inCall, nobody } from './context.js';
import { Moment } from './database.js';
import { Peers } from './peers.js';

type Activity = { actor: string; agent?: string; service: string; area: string; action: string; detail: string; target?: string };

/** Messages for other services. They are written together with the change they are about, so none gets lost. */
@Entity()
@Index(['nextAt'], { where: 'sent_at IS NULL' })
export class Outbox {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'bigint', generated: 'increment' }) seq: string;
  @Column({ type: 'text' }) topic: 'activity' | 'work-order';
  @Column({ type: 'jsonb' }) payload: Activity | WorkOrderNote;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz', default: () => 'now()' }) nextAt: Date;
  @Column({ type: 'int', default: 0 }) tries: number;
  @Moment({ nullable: true }) sentAt: Date | null;
}

const SERVICE = () => process.env.SERVICE_NAME ?? 'kerf';

/** Puts a line in the activity log of the identity service. */
export async function log(db: EntityManager, area: string, action: string, detail = '', target?: string) {
  const { actor, agent } = call();
  await db.insert(Outbox, { topic: 'activity', payload: { actor, agent, service: SERVICE(), area, action, detail, target } });
}
/** Tells the sales service what became of a work order. */
export async function noteWorkOrder(db: EntityManager, note: WorkOrderNote) {
  await db.insert(Outbox, { topic: 'work-order', payload: note as never });
}

/** After a failure: 2, 4, 8 … seconds, and never more than five minutes. */
export const backoff = (tries: number) => Math.min(2 ** tries, 300) * 1000;

@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Outbox');
  private timer: NodeJS.Timeout | undefined;
  private busy: Promise<void> | null = null;
  constructor(
    private readonly db: DataSource,
    private readonly peers: Peers,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.busy ??= inCall(nobody(), () => this.round())
        .catch((e: unknown) => this.logger.warn(`Could not send: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => (this.busy = null));
    }, 1000);
  }
  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.busy;
  }

  /** The rows stay locked while they are sent, so two copies of a service never send the same one. */
  async round() {
    for (const topic of ['activity', 'work-order'] as const) {
      await this.db.transaction(async (tx) => {
        const rows = await tx
          .createQueryBuilder(Outbox, 'o')
          .where('o.topic = :topic AND o.sentAt IS NULL', { topic })
          .orderBy('o.seq')
          .limit(100)
          .setLock('pessimistic_write')
          .setOnLocked('skip_locked')
          .getMany();
        // The oldest one waits for its next try, and the others stay behind it: order matters.
        if (!rows.length || rows[0].nextAt > new Date()) return;
        const sent: string[] = [];
        try {
          if (topic === 'activity') {
            await this.peers.identity.record({ events: rows.map((r) => ({ id: r.id, at: r.createdAt.toISOString(), ...(r.payload as Activity) })) });
            sent.push(...rows.map((r) => r.id));
          } else {
            for (const row of rows) {
              await this.peers.sales.noteWorkOrder(row.payload as WorkOrderNote);
              sent.push(row.id);
            }
          }
        } catch (error) {
          const stuck = rows[sent.length];
          await tx.update(Outbox, stuck.id, { tries: stuck.tries + 1, nextAt: new Date(Date.now() + backoff(stuck.tries + 1)) });
          this.logger.warn(`"${topic}" waits: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (sent.length) await tx.update(Outbox, sent, { sentAt: new Date() });
      });
    }
    await this.db.query(`DELETE FROM outbox WHERE sent_at < now() - interval '7 days'`);
  }
}

@Module({ providers: [OutboxRelay] })
export class OutboxModule {}
