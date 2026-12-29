import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { type ClientKafka, type KafkaContext, type KafkaOptions, Transport } from '@nestjs/microservices';
import { context, propagation, ROOT_CONTEXT } from '@opentelemetry/api';
import { type IHeaders, Kafka, logLevel, Partitioners, type Producer } from 'kafkajs';
import { ASK_RESULTS, type Dead, type Envelope, PREFIX, TOPICS } from './events.js';

export const brokers = (process.env.KAFKA_BROKERS ?? '127.0.0.1:9094').split(',');
/** After this long without a sign of life, Kafka gives the work of a service to another copy of it. */
const SESSION = Number(process.env.KAFKA_SESSION_MS ?? 15_000);
const RETRY = Number(process.env.KAFKA_RETRY_MS ?? 200);
const PARTITIONS = Number(process.env.KAFKA_PARTITIONS ?? 3);
const client = (service: string) => ({ clientId: service, brokers, logLevel: logLevel.ERROR, retry: { initialRetryTime: 200, retries: 12 } });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Tries again for about 20 seconds. */
async function until(work: () => Promise<void>) {
  for (let turn = 1; ; turn++) {
    try {
      return await work();
    } catch (error) {
      if (turn === 40) throw error;
      await wait(500);
    }
  }
}

const log = new Logger('Kafka');
export const kafkaOf = (service: string) => new Kafka({ ...client(service), logCreator: () => ({ log: l }) => log.warn(`${l.message}${l.error ? `: ${String(l.error)}` : ''}`) });

/** Makes the topics that are missing. Every service does it, so they can start in any order. */
export async function createTopics(service: string) {
  const admin = new Kafka({ ...client(service), logLevel: logLevel.NOTHING, retry: { initialRetryTime: 200, retries: 5 } }).admin();
  await admin.connect();
  try {
    const there = new Set(await admin.listTopics());
    const config = (topic: string) => (topic === TOPICS.knowledge ? { numPartitions: 1, configEntries: [{ name: 'cleanup.policy', value: 'compact' }] } : { numPartitions: PARTITIONS });
    const topics = [...Object.values(TOPICS), ASK_RESULTS, `${ASK_RESULTS}.reply`].filter((t) => !there.has(t)).map((topic) => ({ topic, replicationFactor: 1, ...config(topic) }));
    // Two services can make the same topic at the same moment. The second one gets "false", which is fine.
    if (topics.length) await admin.createTopics({ topics }).catch(() => undefined);
    // A new Kafka needs a moment until it can keep messages and remember what a group has read.
    const names = Object.values(TOPICS);
    await until(async () => {
      const { topics: found } = await admin.fetchTopicMetadata({ topics: names });
      if (found.some((t) => t.partitions.some((p) => p.leader < 0))) throw new Error('A topic is not ready yet');
      await Promise.all(names.map((t) => admin.fetchTopicOffsets(t)));
      await admin.fetchOffsets({ groupId: PREFIX + service, topics: names });
    });
  } finally {
    await admin.disconnect();
  }
}

/** The settings for a service that listens. Its group name is how Kafka remembers what it has read. */
export function listener(service: string): KafkaOptions {
  return {
    transport: Transport.KAFKA,
    options: {
      client: client(service),
      consumer: { groupId: PREFIX + service, sessionTimeout: SESSION, heartbeatInterval: SESSION / 5 },
      run: { partitionsConsumedConcurrently: PARTITIONS },
      postfixId: '',
      subscribe: { fromBeginning: true },
      producer: { createPartitioner: Partitioners.DefaultPartitioner },
    },
  };
}
/** The settings for a service that asks a question and waits for the answer. */
export const asker = (service: string): KafkaOptions['options'] => ({ client: client(service), consumer: { groupId: `${PREFIX}${service}-answers` }, postfixId: '', producer: { createPartitioner: Partitioners.DefaultPartitioner } });
export type Asker = ClientKafka;

export type Parcel = { topic: string; key: string; id?: string; type: string; at?: Date | string; data: unknown; trace?: Record<string, string> };

export const envelope = <T extends Envelope>({ id, type, at, data }: Pick<Parcel, 'id' | 'type' | 'at' | 'data'>) => ({ id: id ?? randomUUID(), type, at: new Date(at ?? Date.now()).toISOString(), data }) as T;

/** Sends messages. */
@Injectable()
export class Bus implements OnModuleInit, OnApplicationShutdown {
  private readonly producer: Producer;
  constructor(readonly service: string) {
    // "idempotent": a retry after a lost connection does not write the message a second time.
    this.producer = kafkaOf(service).producer({ idempotent: true, maxInFlightRequests: 1, createPartitioner: Partitioners.DefaultPartitioner, retry: { retries: 5 } });
  }
  async onModuleInit() {
    await this.producer.connect();
  }
  async onApplicationShutdown() {
    await this.producer.disconnect();
  }
  async send(...parcels: Parcel[]) {
    const byTopic = Map.groupBy(parcels, (p) => p.topic);
    const topicMessages = [...byTopic].map(([topic, list]) => ({ topic, messages: list.map((p) => ({ key: p.key, value: p.data === null ? null : JSON.stringify(envelope(p)), headers: { type: p.type, from: this.service, ...p.trace } as IHeaders })) }));
    // Messages go on with the trace they came from, so Jaeger shows the whole way of a question.
    const trace = parcels[0]?.trace;
    const from = trace?.traceparent && parcels.every((p) => p.trace?.traceparent === trace.traceparent) ? propagation.extract(ROOT_CONTEXT, trace) : context.active();
    await context.with(from, () => this.producer.sendBatch({ topicMessages, acks: -1 }));
  }
}
/** The trace that is running now, to go on with it later. */
export function traceNow() {
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  return carrier;
}

/**
 * Does the work for one message. After three tries the message goes to "dead.letters",
 * so one broken message never blocks the ones behind it.
 */
export async function settle(bus: Bus, ctx: KafkaContext, message: Envelope, work: () => Promise<unknown>) {
  for (let turn = 1; ; turn++) {
    try {
      await work();
      return;
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      log.warn(`${message.type} from ${ctx.getTopic()} failed, try ${turn} of 3: ${text}`);
      if (turn < 3) {
        await wait(RETRY * 4 ** turn);
        continue;
      }
      const data: Dead['data'] = { topic: ctx.getTopic(), partition: ctx.getPartition(), offset: ctx.getMessage().offset, group: bus.service, error: text, message };
      await bus.send({ topic: TOPICS.dead, key: message.id, type: 'dead', data });
      return;
    }
  }
}
