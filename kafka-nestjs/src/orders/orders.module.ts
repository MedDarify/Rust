import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { producer } from '../shared/kafka.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [ClientsModule.register([producer('orders')])],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
