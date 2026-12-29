import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { producer } from '../shared/kafka.js';
import { PaymentsController } from './payments.controller.js';

@Module({
  imports: [ClientsModule.register([producer('payments')])],
  controllers: [PaymentsController],
})
export class PaymentsModule {}
