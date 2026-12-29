import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { day, filterId, id, moment, pick, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { PRIORITIES, type User, VISIT_STATUSES } from '../entities/index.js';
import { ScheduleService } from './schedule.service.js';

const Filter = z.object({ from: day, to: day, doctorId: filterId, locationId: filterId, departmentId: filterId });
const Slots = z.object({ doctorId: id('a doctor'), day, kind: text('a kind of visit') });
const reason = z.string().trim().max(300, 'Keep it under 300 characters.').default('');
const Booking = z.object({ patientId: id('a patient'), doctorId: id('a doctor'), kind: text('a kind of visit'), startsAt: moment, reason });
const Move = z.object({ doctorId: id('a doctor'), startsAt: moment });
const Status = z.object({ status: pick(VISIT_STATUSES) });
const Wait = z.object({ patientId: id('a patient'), departmentId: id('a department'), doctorId: id('a doctor').nullable().default(null), kind: text('a kind of visit'), priority: pick(PRIORITIES) });

@Controller()
export class ScheduleController {
  constructor(
    private readonly schedule: ScheduleService,
    private readonly db: DataSource,
  ) {}

  @Need('schedule') @Get('appointments') list(@Query(new Check(Filter)) f: z.infer<typeof Filter>) {
    return this.schedule.list(f);
  }
  @Need('schedule') @Get('appointments/slots') slots(@Query(new Check(Slots)) q: z.infer<typeof Slots>) {
    return this.schedule.slots(q.doctorId, q.day, q.kind);
  }
  @Need('schedule', 'edit') @Post('appointments') async book(@Me() me: User, @Body(new Check(Booking)) b: z.infer<typeof Booking>) {
    const made = await this.db.transaction((m) => this.schedule.book(m, me, b));
    return { id: made.id };
  }
  @Need('schedule', 'edit') @Patch('appointments/:id') move(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Move)) b: z.infer<typeof Move>) {
    return this.schedule.move(me, key, b);
  }
  // Nurses move patients along without planning the schedule.
  @Need(['schedule', 'flow'], 'edit') @HttpCode(200) @Post('appointments/:id/status') status(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Status)) b: z.infer<typeof Status>) {
    return this.schedule.setStatus(me, key, b.status);
  }
  @Need('schedule') @Get('waitlist') waitlist() {
    return this.schedule.waitlist();
  }
  @Need('schedule', 'edit') @Post('waitlist') wait(@Me() me: User, @Body(new Check(Wait)) b: z.infer<typeof Wait>) {
    return this.schedule.addToWaitlist(me, b);
  }
  @Need('schedule', 'edit') @Delete('waitlist/:id') unwait(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.schedule.removeFromWaitlist(me, key);
  }
  @Need('schedule', 'edit') @Post('waitlist/:id/book') async bookWaiting(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Move)) b: z.infer<typeof Move>) {
    const made = await this.db.transaction((m) => this.schedule.bookFromWaitlist(m, me, key, b.doctorId, b.startsAt));
    return { id: made.id };
  }
}
