import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { PAYMENT_DONE, type PaymentDone } from '../shared/events.js';
import { CreateOrderDto } from './create-order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  // From the outside world, over HTTP
  @Post()
  create(@Body() order: CreateOrderDto) {
    return this.orders.create(order);
  }

  @Get()
  all() {
    return this.orders.all();
  }

  @Get(':id')
  one(@Param('id') id: string) {
    return this.orders.one(id);
  }

  // From the payments service, through Kafka
  @EventPattern<string>(PAYMENT_DONE)
  paymentDone(@Payload() payment: PaymentDone) {
    this.orders.finish(payment);
  }
}
