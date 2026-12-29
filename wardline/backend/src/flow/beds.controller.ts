import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { id, pick, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { DISCHARGE_STEPS, type User } from '../entities/index.js';
import { BedsService } from './beds.service.js';

const Admit = z.object({ patientId: id('a patient'), reason: text('a reason', 200), days: whole('the number of days', 1, 60) });
const Plan = z.object({ step: pick(DISCHARGE_STEPS).optional(), days: whole('the number of days', 0, 60).optional() }).refine((p) => p.step !== undefined || p.days !== undefined, 'Nothing to change.');
const Status = z.object({ status: pick(['AVAILABLE', 'RESERVED', 'CLEANING', 'MAINTENANCE'] as const) });

@Controller()
export class BedsController {
  constructor(
    private readonly beds: BedsService,
    private readonly db: DataSource,
  ) {}

  @Need('flow') @Get('beds') map() {
    return this.beds.map();
  }
  @Need('flow', 'edit') @Post('beds/:id/admit') admit(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Admit)) b: z.infer<typeof Admit>) {
    return this.beds.admit(me, key, b);
  }
  @Need('flow', 'edit') @HttpCode(200) @Post('beds/:id/status') status(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Status)) b: z.infer<typeof Status>) {
    return this.beds.setStatus(me, key, b.status);
  }
  @Need('flow', 'edit') @HttpCode(200) @Post('beds/:id/first') async first(@Me() me: User, @Param('id', Uuid) key: string) {
    await this.db.transaction((m) => this.beds.cleanFirst(m, me, key));
    return { ok: true };
  }
  @Need('flow', 'edit') @Patch('stays/:id') plan(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Plan)) b: z.infer<typeof Plan>) {
    return this.beds.plan(me, key, b);
  }
  @Need('flow', 'edit') @HttpCode(200) @Post('stays/:id/discharge') discharge(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.beds.discharge(me, key);
  }
}
