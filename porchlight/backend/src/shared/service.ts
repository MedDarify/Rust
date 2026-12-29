import 'reflect-metadata';
import { Logger, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { MicroserviceOptions } from '@nestjs/microservices';
import { createTopics, listener } from './kafka.js';
import { Knowledge } from './knowledge.js';

/** Starts a service that only listens to Kafka. */
export async function startService(name: string, module: Type, needs?: 'knowledge') {
  const log = new Logger(name);
  try {
    await createTopics(name);
    const app = await NestFactory.createMicroservice<MicroserviceOptions>(module, { ...listener(name), logger: ['error', 'warn', 'log'] });
    app.enableShutdownHooks();
    // First everything the service has to know, and then the messages.
    if (needs) await app.get(Knowledge).load();
    await app.listen();
    log.log('Listening');
  } catch (error) {
    log.error(`Could not start: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
