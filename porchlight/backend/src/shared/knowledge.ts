import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import type { Consumer } from 'kafkajs';
import { type AnswerKnowledge, type HelperId, type HelperKnowledge, type Known, PREFIX, type RulesKnowledge, type ShopKnowledge, TOPICS } from './events.js';
import { kafkaOf } from './kafka.js';

/**
 * What the helpers may know and do, read from the compacted topic "team.knowledge".
 * Kafka is the only store: a service that starts reads the topic from the first message and is up to date.
 */
@Injectable()
export class Knowledge implements OnApplicationShutdown {
  shop: ShopKnowledge | null = null;
  rules: RulesKnowledge = { from: 0, to: 1440, maxTries: 3, alone: [] };
  readonly helpers = new Map<HelperId, HelperKnowledge>();
  readonly answers = new Map<string, AnswerKnowledge>();
  private consumer?: Consumer;

  constructor(private readonly service: string) {}

  /** Comes back when everything that is in the topic now was read. */
  async load() {
    const kafka = kafkaOf(this.service);
    const admin = kafka.admin();
    await admin.connect();
    const ends = new Map((await admin.fetchTopicOffsets(TOPICS.knowledge)).map((o) => [o.partition, Number(o.high)]));
    const starts = new Map((await admin.fetchTopicOffsets(TOPICS.knowledge)).map((o) => [o.partition, Number(o.low)]));
    await admin.disconnect();
    const open = new Set([...ends].filter(([p, end]) => end > (starts.get(p) ?? 0)).map(([p]) => p));
    // A group of its own for every start: each copy of a service needs all of the knowledge, not a share of it.
    this.consumer = kafka.consumer({ groupId: `${PREFIX}${this.service}-knowledge-${randomUUID().slice(0, 8)}` });
    await this.consumer.connect();
    await this.consumer.subscribe({ topic: TOPICS.knowledge, fromBeginning: true });
    await new Promise<void>((done, failed) => {
      if (!open.size) done();
      this.consumer?.run({
        autoCommit: false,
        // By batch, because compaction can remove the last message and a batch still says how far it went.
        eachBatch: async (turn) => {
          const { batch } = turn;
          for (const m of batch.messages) {
            this.take(String(m.key), m.value ? (JSON.parse(m.value.toString()) as Known) : null);
            turn.resolveOffset(m.offset);
          }
          await turn.heartbeat();
          if (Number(batch.lastOffset()) + 1 >= (ends.get(batch.partition) ?? 0)) open.delete(batch.partition);
          if (!open.size) done();
        },
      }).catch(failed);
    });
    new Logger('Knowledge').log(`${this.answers.size} approved answers, ${this.helpers.size} helpers`);
  }
  async onApplicationShutdown() {
    await this.consumer?.disconnect();
  }

  take(key: string, message: Known | null) {
    if (!message) this.answers.delete(key.slice(key.indexOf(':') + 1));
    else if (message.type === 'shop') this.shop = message.data;
    else if (message.type === 'rules') this.rules = message.data;
    else if (message.type === 'helper') this.helpers.set(message.data.id, message.data);
    else this.answers.set(message.data.id, message.data);
  }
  /** Is this helper at work right now? */
  working(id: HelperId) {
    return !this.shop?.paused && (this.helpers.get(id)?.on ?? false);
  }
}
