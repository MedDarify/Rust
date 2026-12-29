import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { serveDocs } from './common/docs.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. See .env.example.');

const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] });
app.setGlobalPrefix('api');
app.disable('x-powered-by');
app.set('etag', false);
app.useBodyParser('json', { limit: '2mb' });
app.use((_req: unknown, res: { setHeader: (name: string, value: string) => void }, next: () => void) => {
  // Answers hold private chats, so no cache may keep them.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
serveDocs(app);
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 4700);
await app.listen(port, '0.0.0.0');
new Logger('Gloam').log(`Listening on port ${port}. Documentation: /api/docs`);
