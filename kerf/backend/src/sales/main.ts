import { Module } from '@nestjs/common';
import { boot } from '../common/boot.js';
import { database } from '../common/database.js';
import { watchers } from '../common/observe.js';
import { OutboxModule } from '../common/outbox.js';
import { PeersModule } from '../common/peers.js';
import { options } from './data-source.js';
import { FinanceService } from './finance.service.js';
import { OrdersService } from './orders.service.js';
import { SalesController } from './sales.controller.js';
import { SeedService } from './seed.service.js';

@Module({ imports: [...watchers('sales'), database(options), PeersModule.to('identity', 'production', 'supply'), OutboxModule], controllers: [SalesController], providers: [SeedService, OrdersService, FinanceService] })
class SalesModule {}

await boot('sales', SalesModule);
