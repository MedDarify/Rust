import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { consumer, createTopics } from '../shared/kafka.js';
import { PaymentsModule } from './payments.module.js';

await createTopics('payments');

// No HTTP here: this service only listens to Kafka.
const app = await NestFactory.createMicroservice(PaymentsModule, { ...consumer('payments'), logger: ['log', 'warn', 'error'] });
app.enableShutdownHooks();
await app.listen();
new Logger('Payments').log('Ready, waiting for orders');
