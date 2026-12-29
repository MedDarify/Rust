import { setTimeout as wait } from 'node:timers/promises';
import { Controller, Inject, Logger } from '@nestjs/common';
import { ClientKafka, Ctx, EventPattern, KafkaContext, Payload } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { ORDER_CREATED, PAYMENT_DONE, type OrderCreated, type PaymentDone } from '../shared/events.js';
import { KAFKA, place } from '../shared/kafka.js';

const LIMIT = 1000;

@Controller()
export class PaymentsController {
  private readonly log = new Logger('Payments');
  private readonly done = new Set<string>();

  constructor(@Inject(KAFKA) private readonly kafka: ClientKafka) {}

  @EventPattern<string>(ORDER_CREATED)
  async pay(@Payload() order: OrderCreated, @Ctx() context: KafkaContext) {
    // Kafka can deliver a message twice, for example after a crash. Nobody should pay twice.
    if (this.done.has(order.orderId)) return;

    this.log.log(`Taking ${order.total} from ${order.customer} ${place(context)}`);
    await wait(1000); // a real service would call the bank here

    const paid = order.total <= LIMIT;
    const event: PaymentDone = {
      orderId: order.orderId,
      customer: order.customer,
      paid,
      reason: paid ? undefined : `The limit is ${LIMIT}`,
    };
    await lastValueFrom(this.kafka.emit(PAYMENT_DONE, { key: order.orderId, value: event }));
    this.done.add(order.orderId);
  }
}
