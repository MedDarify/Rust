import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, KafkaContext, Payload } from '@nestjs/microservices';
import { ORDER_CREATED, PAYMENT_DONE, type OrderCreated, type PaymentDone } from '../shared/events.js';
import { place } from '../shared/kafka.js';

@Controller()
export class NotificationsController {
  private readonly log = new Logger('Notifications');

  // The payments service reads this same message. Neither service knows about the other.
  @EventPattern<string>(ORDER_CREATED)
  orderCreated(@Payload() order: OrderCreated, @Ctx() context: KafkaContext) {
    this.log.log(`Email to ${order.customer}: we received your order for ${order.product} ${place(context)}`);
  }

  @EventPattern<string>(PAYMENT_DONE)
  paymentDone(@Payload() payment: PaymentDone, @Ctx() context: KafkaContext) {
    const text = payment.paid ? 'your payment is accepted' : `your payment is refused. ${payment.reason}`;
    this.log.log(`Email to ${payment.customer}: ${text} ${place(context)}`);
  }
}
