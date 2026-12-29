import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, KafkaContext, Payload } from '@nestjs/microservices';
import { type Heard, TOPICS } from '../shared/events.js';
import { Bus, settle } from '../shared/kafka.js';
import { Knowledge } from '../shared/knowledge.js';
import { HELPER_OF } from './builtin.js';
import { type Engine, engine } from './claude.js';

/** The AI team. It keeps nothing: what it needs comes with the message or from the topic "team.knowledge". */
@Controller()
export class HelpersController {
  private readonly log = new Logger('Helpers');
  private readonly answer: Engine = engine((text) => this.log.warn(text));
  constructor(
    private readonly bus: Bus,
    private readonly knowledge: Knowledge,
  ) {}

  @EventPattern<string>(TOPICS.messages) heard(@Payload() message: Heard, @Ctx() ctx: KafkaContext) {
    return settle(this.bus, ctx, message, async () => {
      const { shop, helpers, answers } = this.knowledge;
      const helper = helpers.get(HELPER_OF[message.data.channel]);
      if (!shop || !helper) throw new Error('The helpers do not know the shop yet');
      const data = await this.answer(message.data, { shop, helper, answers: [...answers.values()] });
      // The id comes from the question. If Kafka brings the question twice, the api sees the same id and answers once.
      await this.bus.send({ topic: TOPICS.replies, key: message.data.conversationId, id: `reply:${message.id}`, type: 'reply', data });
      this.log.log(`${message.data.channel} ${message.data.conversationId.slice(0, 8)}: ${data.by} answered`);
    });
  }
}
