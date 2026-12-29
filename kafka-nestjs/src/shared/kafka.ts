import {
    Transport,
    type ClientProviderOptions,
    type KafkaContext,
    type KafkaOptions,
} from "@nestjs/microservices";
import { Kafka, logLevel, Partitioners } from "kafkajs";
import { ORDER_CREATED, PAYMENT_DONE } from "./events.js";

const brokers = [process.env.KAFKA_BROKER ?? "localhost:9092"];

/** The name used to inject the producer: `@Inject(KAFKA) kafka: ClientKafka` */
export const KAFKA = "KAFKA";

/** For services that SEND messages (producer). */
export function producer(service: string): ClientProviderOptions {
    return {
        name: KAFKA,
        transport: Transport.KAFKA,
        options: {
            client: { clientId: service, brokers, logLevel: logLevel.ERROR },
            producerOnlyMode: true,
            producer: { createPartitioner: Partitioners.DefaultPartitioner },
        },
    };
}

/** For services that RECEIVE messages (consumer). */
export function consumer(service: string): KafkaOptions {
    return {
        transport: Transport.KAFKA,
        options: {
            client: { clientId: service, brokers, logLevel: logLevel.ERROR },
            consumer: { groupId: service },
            postfixId: "", // Nest adds "-server" to the group name without this
            subscribe: { fromBeginning: true }, // a new group starts with the oldest message
            producer: { createPartitioner: Partitioners.DefaultPartitioner },
        },
    };
}

/** Makes the topics if they don't exist yet. Every service calls it, so they can start in any order. */
export async function createTopics(service: string) {
    const admin = new Kafka({
        clientId: service,
        brokers,
        logLevel: logLevel.NOTHING,
    }).admin();
    await admin.connect().catch(() => {
        console.error(
            `Can't reach Kafka on ${brokers}. Start it with: npm run kafka`,
        );
        process.exit(1);
    });
    await admin.createTopics({
        topics: [ORDER_CREATED, PAYMENT_DONE].map((topic) => ({
            topic,
            numPartitions: 3,
            replicationFactor: 1,
        })),
    });
    await admin.disconnect();
}

/** Where a message is stored in Kafka, for the logs. */
export function place(context: KafkaContext) {
    return `[${context.getTopic()}, partition ${context.getPartition()}, message ${context.getMessage().offset}]`;
}
