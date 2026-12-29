import { Module } from '@nestjs/common';
import { boot } from '../common/boot.js';
import { database } from '../common/database.js';
import { watchers } from '../common/observe.js';
import { OutboxModule } from '../common/outbox.js';
import { PeersModule } from '../common/peers.js';
import { options } from './data-source.js';
import { FloorService } from './floor.service.js';
import { OrdersService } from './orders.service.js';
import { ProductionController } from './production.controller.js';
import { PulseService } from './pulse.service.js';
import { QualityService } from './quality.service.js';
import { ReportsService } from './reports.service.js';
import { SeedService } from './seed.service.js';

@Module({
  imports: [...watchers('production'), database(options), PeersModule.to('identity', 'supply', 'sales'), OutboxModule],
  controllers: [ProductionController],
  providers: [SeedService, FloorService, OrdersService, QualityService, ReportsService, PulseService],
})
class ProductionModule {}

await boot('production', ProductionModule);
