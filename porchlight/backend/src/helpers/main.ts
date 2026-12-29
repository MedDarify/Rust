import { Module } from '@nestjs/common';
import { Bus } from '../shared/kafka.js';
import { Knowledge } from '../shared/knowledge.js';
import { startService } from '../shared/service.js';
import { HelpersController } from './helpers.controller.js';

@Module({
  controllers: [HelpersController],
  providers: [{ provide: Bus, useFactory: () => new Bus('helpers') }, { provide: Knowledge, useFactory: () => new Knowledge('helpers') }],
})
class HelpersModule {}

await startService('helpers', HelpersModule, 'knowledge');
