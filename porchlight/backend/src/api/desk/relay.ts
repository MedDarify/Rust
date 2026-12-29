import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource, In, IsNull, LessThan, Not } from 'typeorm';
import { DAY, HOUR } from '../../core/time.js';
import { Bus, type Parcel } from '../../shared/kafka.js';
import { Outbox, Seen } from '../entities/index.js';

const BATCH = 500;

/** Carries the messages from the outbox to Kafka, in the order they were written. */
@Injectable()
export class Relay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Outbox');
  private running: Promise<void> | null = null;
  private again = false;
  private down = false;
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly db: DataSource,
    private readonly bus: Bus,
  ) {}

  onApplicationBootstrap() {
    // Normally kick() is enough. The timer sends what was left when Kafka was away, or when the server stopped too early.
    this.timers = [setInterval(() => this.kick(), 2000), setInterval(() => void this.tidy().catch((e) => this.log.warn(String(e))), HOUR)];
    this.kick();
  }
  async onApplicationShutdown() {
    for (const t of this.timers) clearInterval(t);
    await this.running;
  }

  kick() {
    this.again = true;
    this.running ??= this.run().finally(() => (this.running = null));
  }
  private async run() {
    while (this.again) {
      this.again = false;
      try {
        while (await this.batch());
        if (this.down) this.log.log('Kafka is back, the waiting messages were sent');
        this.down = false;
      } catch (error) {
        // The messages stay in the outbox, so nothing is lost while Kafka is away.
        if (!this.down) this.log.warn(`Kafka does not take messages, they wait in the outbox: ${error instanceof Error ? error.message : String(error)}`);
        this.down = true;
        return;
      }
    }
  }
  private batch() {
    return this.db.transaction(async (m) => {
      // With two copies of the api only one sends at a time, which keeps the order.
      const [{ mine }] = await m.query<{ mine: boolean }[]>('SELECT pg_try_advisory_xact_lock(7) AS mine');
      if (!mine) return false;
      const rows = await m.find(Outbox, { where: { sentAt: IsNull() }, order: { id: 'ASC' }, take: BATCH });
      let part: Parcel[] = [];
      for (const [i, row] of rows.entries()) {
        part.push({ topic: row.topic, key: row.key, id: row.messageId, type: row.type, at: row.at, data: row.data, trace: row.trace });
        if (rows[i + 1]?.trace.traceparent === row.trace.traceparent && i + 1 < rows.length) continue;
        await this.bus.send(...part);
        part = [];
      }
      if (rows.length) await m.update(Outbox, { id: In(rows.map((r) => r.id)) }, { sentAt: new Date() });
      return rows.length === BATCH;
    });
  }
  async tidy() {
    await this.db.getRepository(Outbox).delete({ sentAt: Not(IsNull()), at: LessThan(new Date(Date.now() - DAY)) });
    await this.db.getRepository(Seen).delete({ at: LessThan(new Date(Date.now() - 14 * DAY)) });
  }
}
