import { Controller } from '@nestjs/common';
import { Ctx, EventPattern, KafkaContext, Payload } from '@nestjs/microservices';
import { type Dead, type Reply, type Report, TOPICS } from '../shared/events.js';
import { Bus, settle } from '../shared/kafka.js';
import { TalksService } from './talks/talks.service.js';

/** What comes back from the other services. */
@Controller()
export class InboxController {
  constructor(
    private readonly bus: Bus,
    private readonly talks: TalksService,
  ) {}

  @EventPattern<string>(TOPICS.replies) reply(@Payload() message: Reply, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, () => this.talks.apply(message));
  }
  @EventPattern<string>(TOPICS.reports) report(@Payload() message: Report, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, () => this.talks.report(message));
  }
  @EventPattern<string>(TOPICS.dead) dead(@Payload() message: Dead) {
    // A dead letter that fails must not become a dead letter again.
    return this.talks.dead(message).catch(() => undefined);
  }
}
