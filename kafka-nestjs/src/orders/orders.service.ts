import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { ORDER_CREATED, type OrderCreated, type PaymentDone } from '../shared/events.js';
import { KAFKA } from '../shared/kafka.js';
import type { CreateOrderDto } from './create-order.dto.js';

export interface Order extends CreateOrderDto {
  id: string;
  status: 'PENDING' | 'PAID' | 'REFUSED';
  reason?: string;
}

@Injectable()
export class OrdersService {
  private readonly log = new Logger('Orders');
  // Kept in memory to keep the example small. A real service would use a database.
  private readonly orders = new Map<string, Order>();

  constructor(@Inject(KAFKA) private readonly kafka: ClientKafka) {}

  async create({ customer, product, total }: CreateOrderDto) {
    const order: Order = { id: randomUUID(), customer, product, total, status: 'PENDING' };
    this.orders.set(order.id, order);

    const event: OrderCreated = { orderId: order.id, customer, product, total };
    // Messages with the same key go to the same partition, so they stay in order.
    await lastValueFrom(this.kafka.emit(ORDER_CREATED, { key: order.id, value: event }));
    this.log.log(`Sent ${ORDER_CREATED} for ${customer}'s ${product}`);
    return order;
  }

  finish({ orderId, paid, reason }: PaymentDone) {
    const order = this.orders.get(orderId);
    if (!order) return; // made before the last restart
    order.status = paid ? 'PAID' : 'REFUSED';
    order.reason = reason;
    this.log.log(`${order.customer}'s ${order.product} is now ${order.status}`);
  }

  all() {
    return [...this.orders.values()];
  }

  one(id: string) {
    const order = this.orders.get(id);
    if (!order) throw new NotFoundException(`There is no order ${id}`);
    return order;
  }
}
