import 'reflect-metadata';
import { Logger, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { factoryOptions, saveGraph, watchers } from '../common/observe.js';
import { PeersModule } from '../common/peers.js';
import { NAMES } from '../common/services.js';
import { AccessGuard, startCall } from './access.js';
import { AdminController } from './admin.controller.js';
import { AgentsController } from './agents.controller.js';
import { AuthController } from './auth.controller.js';
import { serveDocs } from './docs.js';
import { OverviewController } from './overview.controller.js';
import { ProblemFilter, validation } from './problems.js';
import { ProductionController } from './production.controller.js';
import { SalesController } from './sales.controller.js';
import { StatusService } from './status.service.js';
import { SupplyController } from './supply.controller.js';

/** The only service the browser can reach. It keeps nothing: it checks who asks and passes the question on. */
@Module({
  imports: [...watchers('gateway'), PeersModule.to(...NAMES)],
  controllers: [AuthController, OverviewController, ProductionController, SupplyController, SalesController, AgentsController, AdminController],
  providers: [StatusService, { provide: APP_GUARD, useClass: AccessGuard }, { provide: APP_FILTER, useClass: ProblemFilter }],
})
class GatewayModule {}

const app = await NestFactory.create<NestExpressApplication>(GatewayModule, factoryOptions());
saveGraph(app);
app.setGlobalPrefix('api');
app.disable('x-powered-by');
app.set('etag', false);
app.use(startCall);
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.useGlobalPipes(validation);
if (process.env.SWAGGER !== 'false') serveDocs(app);
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 4300);
await app.listen(port, '0.0.0.0');
new Logger('Kerf').log(`gateway listens on port ${port}`);
