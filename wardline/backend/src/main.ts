import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. See .env.example.');

const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] });
app.setGlobalPrefix('api');
app.disable('x-powered-by');
app.set('etag', false);
app.use((_req: unknown, res: { setHeader: (name: string, value: string) => void }, next: () => void) => {
  // Answers hold patient data, so no cache may keep them.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 4200);
await app.listen(port, '0.0.0.0');
new Logger('Wardline').log(`Listening on port ${port}`);
