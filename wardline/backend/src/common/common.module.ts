import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { ClockService } from './clock.service.js';

@Global()
@Module({ providers: [AuditService, ClockService], exports: [AuditService, ClockService] })
export class CommonModule {}
