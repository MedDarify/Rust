import { Module } from '@nestjs/common';
import { boot } from '../common/boot.js';
import { database } from '../common/database.js';
import { watchers } from '../common/observe.js';
import { OutboxModule } from '../common/outbox.js';
import { PeersModule } from '../common/peers.js';
import { options } from './data-source.js';
import { PurchasingService } from './purchasing.service.js';
import { SeedService } from './seed.service.js';
import { StockService } from './stock.service.js';
import { SupplyController } from './supply.controller.js';

@Module({ imports: [...watchers('supply'), database(options), PeersModule.to('identity'), OutboxModule], controllers: [SupplyController], providers: [SeedService, StockService, PurchasingService] })
class SupplyModule {}

await boot('supply', SupplyModule);
