import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { Admin, Consumer } from 'kafkajs';
import { DataSource, type QueryDeepPartialEntity } from 'typeorm';
import { type Envelope, PREFIX, TOPICS } from '../../shared/events.js';
import { kafkaOf } from '../../shared/kafka.js';
import { Desk } from '../desk/desk.js';
import { Live } from '../desk/live.js';
import { Activity } from '../entities/index.js';

const KEEP = 1000;
/** Who reads what. The page "Behind the scenes" shows how far each of them is. */
const READERS: [group: string, topic: string][] = [
  ['helpers', TOPICS.messages], ['api', TOPICS.replies], ['courier', TOPICS.orders], ['courier', TOPICS.desk], ['results', TOPICS.desk], ['api', TOPICS.reports], ['api', TOPICS.dead],
];

/** Reads every topic a second time, in a group of its own, only to show what is going on. The other services do not notice. */
@Injectable()
export class Watcher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly consumer: Consumer;
  private readonly admin: Admin;
  private readonly log = new Logger('Watcher');
  private ready: Promise<void> | null = null;
  private counted: { at: number; lag: { group: string; topic: string; read: number; written: number }[] } | null = null;
  constructor(
    private readonly db: DataSource,
    private readonly desk: Desk,
    private readonly live: Live,
  ) {
    const kafka = kafkaOf('api');
    this.consumer = kafka.consumer({ groupId: `${PREFIX}watcher` });
    this.admin = kafka.admin();
  }

  onApplicationBootstrap() {
    this.ready = this.run().catch((e: unknown) => this.log.warn(String(e)));
  }
  async onApplicationShutdown() {
    await this.ready;
    await Promise.all([this.consumer.disconnect(), this.admin.disconnect()]);
  }
  private async run() {
    await Promise.all([this.admin.connect(), this.consumer.connect()]);
    await this.consumer.subscribe({ topics: Object.values(TOPICS), fromBeginning: true });
    await this.consumer.run({
      eachBatch: async ({ batch }) => {
        const rows = batch.messages.slice(-KEEP).map((m) => {
          const e = m.value ? (JSON.parse(m.value.toString()) as Envelope) : null;
          const header = (name: string) => m.headers?.[name]?.toString() ?? '';
          return { topic: batch.topic, partition: batch.partition, offset: m.offset, key: m.key?.toString() ?? '', type: e?.type ?? `${header('type')} removed`, from: header('from'), data: e?.data ?? null, sentAt: new Date(Number(m.timestamp)) };
        }) as QueryDeepPartialEntity<Activity>[];
        for (let i = 0; i < rows.length; i += 200) await this.db.getRepository(Activity).insert(rows.slice(i, i + 200));
        await this.db.query('DELETE FROM activity WHERE id <= (SELECT max(id) FROM activity) - $1', [KEEP * 2]);
        if (await this.desk.find()) this.live.push({ tags: ['Scenes'] });
      },
    });
  }

  /** How many messages wait to be read. */
  async lag() {
    if (this.counted && Date.now() - this.counted.at < 1500) return this.counted.lag;
    try {
      const ends = new Map(await Promise.all([...new Set(READERS.map(([, t]) => t))].map(async (t) => [t, await this.admin.fetchTopicOffsets(t)] as const)));
      const lag = await Promise.all(
        READERS.map(async ([group, topic]) => {
          const [read] = await this.admin.fetchOffsets({ groupId: PREFIX + group, topics: [topic] });
          const end = ends.get(topic) ?? [];
          const written = end.reduce((n, p) => n + Number(p.high), 0);
          // -1 means: nothing read yet.
          return { group, topic, written, read: read.partitions.reduce((n, p) => n + Math.max(0, Number(p.offset)), 0) };
        }),
      );
      this.counted = { at: Date.now(), lag };
      return lag;
    } catch {
      return [];
    }
  }
  async dead() {
    return (await this.admin.fetchTopicOffsets(TOPICS.dead).catch(() => [])).reduce((n, p) => n + Number(p.high), 0);
  }
}
