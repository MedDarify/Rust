import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentsController } from './agents/agents.controller.js';
import { AgentsService } from './agents/agents.service.js';
import { AskService } from './agents/ask.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { BillingController } from './billing/billing.controller.js';
import { BillingService } from './billing/billing.service.js';
import { AccessGuard } from './common/access.js';
import { CommonModule } from './common/common.module.js';
import { ProblemFilter } from './common/problem.js';
import { options } from './data-source.js';
import { DemoService } from './demo/demo.service.js';
import { BedsController } from './flow/beds.controller.js';
import { BedsService } from './flow/beds.service.js';
import { LabsController } from './labs/labs.controller.js';
import { LabsService } from './labs/labs.service.js';
import { NetworkController } from './network/network.controller.js';
import { NetworkService } from './network/network.service.js';
import { OverviewController } from './overview/overview.controller.js';
import { OverviewService } from './overview/overview.service.js';
import { PatientsController } from './patients/patients.controller.js';
import { PatientsService } from './patients/patients.service.js';
import { ScheduleController } from './schedule/schedule.controller.js';
import { ScheduleService } from './schedule/schedule.service.js';
import { StaffController } from './staff/staff.controller.js';
import { StaffService } from './staff/staff.service.js';

@Module({ controllers: [AuthController], providers: [AuthService] })
class AuthModule {}
@Module({ controllers: [NetworkController], providers: [NetworkService] })
class NetworkModule {}
@Module({ controllers: [PatientsController], providers: [PatientsService] })
class PatientsModule {}
@Module({ controllers: [ScheduleController], providers: [ScheduleService], exports: [ScheduleService] })
class ScheduleModule {}
@Module({ controllers: [BedsController], providers: [BedsService], exports: [BedsService] })
class FlowModule {}
@Module({ controllers: [LabsController], providers: [LabsService] })
class LabsModule {}
@Module({ controllers: [BillingController], providers: [BillingService], exports: [BillingService] })
class BillingModule {}
@Module({ controllers: [StaffController], providers: [StaffService], exports: [StaffService] })
class StaffModule {}
@Module({ imports: [ScheduleModule, BillingModule, StaffModule, FlowModule], controllers: [AgentsController], providers: [AgentsService, AskService] })
class AgentsModule {}
@Module({ imports: [FlowModule, BillingModule], controllers: [OverviewController], providers: [OverviewService] })
class OverviewModule {}
@Module({ providers: [DemoService] })
class DemoModule {}

@Module({
  imports: [
    TypeOrmModule.forRoot({ ...options, retryAttempts: 5 }),
    CommonModule,
    // Before the agents, so they have something to look at on the first start.
    DemoModule,
    AuthModule,
    NetworkModule,
    PatientsModule,
    ScheduleModule,
    FlowModule,
    LabsModule,
    BillingModule,
    StaffModule,
    AgentsModule,
    OverviewModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
