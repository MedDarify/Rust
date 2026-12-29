import { Controller, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { Ctx, EventPattern, KafkaContext, Payload } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';
import { type DeskEvent, type Order, TOPICS } from '../shared/events.js';
import { Bus, settle } from '../shared/kafka.js';
import { Knowledge } from '../shared/knowledge.js';
import { ownSchema, SnakeNames } from '../shared/names.js';
import { startService } from '../shared/service.js';
import { CourierService } from './courier.service.js';
import { Job } from './job.js';
import { Courier1798500000001 } from './migrations.js';

@Controller()
class CourierController implements OnApplicationBootstrap {
  constructor(
    private readonly bus: Bus,
    private readonly courier: CourierService,
  ) {}
  onApplicationBootstrap() {
    this.courier.start();
  }
  @EventPattern<string>(TOPICS.orders) order(@Payload() message: Order, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, () => this.courier.order(message));
  }
  @EventPattern<string>(TOPICS.desk) event(@Payload() message: DeskEvent, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, () => this.courier.visit(message));
  }
}

@Module({
  imports: [TypeOrmModule.forRoot({ type: 'postgres', url: process.env.DATABASE_URL, schema: 'courier', entities: [Job], migrations: [Courier1798500000001], migrationsRun: true, namingStrategy: new SnakeNames(), extra: { max: 5 }, retryAttempts: 5 })],
  controllers: [CourierController],
  providers: [CourierService, { provide: Bus, useFactory: () => new Bus('courier') }, { provide: Knowledge, useFactory: () => new Knowledge('courier') }],
})
class CourierModule {}

await ownSchema('courier');
await startService('courier', CourierModule, 'knowledge');
