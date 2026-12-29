import { Module } from '@nestjs/common';
import { boot } from '../common/boot.js';
import { database } from '../common/database.js';
import { watchers } from '../common/observe.js';
import { OutboxModule } from '../common/outbox.js';
import { PeersModule } from '../common/peers.js';
import { AgentsController } from './agents.controller.js';
import { AgentsService } from './agents.service.js';
import { AskService } from './ask.service.js';
import { options } from './data-source.js';

@Module({ imports: [...watchers('agents'), database(options), PeersModule.to('identity', 'production', 'supply', 'sales'), OutboxModule], controllers: [AgentsController], providers: [AgentsService, AskService] })
class AgentsModule {}

await boot('agents', AgentsModule);
