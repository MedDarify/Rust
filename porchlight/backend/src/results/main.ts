import { Controller, Module } from '@nestjs/common';
import { Ctx, EventPattern, KafkaContext, MessagePattern, Payload } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ASK_RESULTS, type AskResults, type DeskEvent, TOPICS } from '../shared/events.js';
import { Bus, settle } from '../shared/kafka.js';
import { ownSchema, SnakeNames } from '../shared/names.js';
import { startService } from '../shared/service.js';
import { ResultsService } from './results.service.js';
import { Results1798500000002 } from './tables.js';

@Controller()
class ResultsController {
  constructor(
    private readonly bus: Bus,
    private readonly results: ResultsService,
  ) {}
  /** Something happened: count it. */
  @EventPattern<string>(TOPICS.desk) event(@Payload() message: DeskEvent, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, () => this.results.count(message));
  }
  /** The api asks for the numbers of a period. What this returns goes back over Kafka. */
  @MessagePattern<string>(ASK_RESULTS) ask(@Payload() range: AskResults) {
    return this.results.results(range);
  }
}

@Module({
  imports: [TypeOrmModule.forRoot({ type: 'postgres', url: process.env.DATABASE_URL, schema: 'results', entities: [], migrations: [Results1798500000002], migrationsRun: true, namingStrategy: new SnakeNames(), extra: { max: 6 }, retryAttempts: 5 })],
  controllers: [ResultsController],
  providers: [ResultsService, { provide: Bus, useFactory: () => new Bus('results') }],
})
class ResultsModule {}

await ownSchema('results');
await startService('results', ResultsModule);
