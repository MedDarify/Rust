import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { day, id, pick, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { STAFF_KINDS, type User } from '../entities/index.js';
import { StaffService } from './staff.service.js';

const workDays = z.array(z.number().int().min(0).max(6)).max(7);
const minute = (what: string) => whole(what, 0, 1440);
const Person = z.object({ name: text('a name'), kind: pick(STAFF_KINDS), title: text('a job title'), departmentId: id('a department'), locationId: id('a location'), unitId: id('a ward').nullable().default(null), workDays: workDays.default([]), startMinute: minute('the start').default(480), endMinute: minute('the end').default(1080), maxHours: whole('the hours', 8, 60).default(48) });
const Change = z.object({ active: z.boolean(), workDays, startMinute: minute('the start'), endMinute: minute('the end'), maxHours: whole('the hours', 8, 60) }).partial().refine((c) => Object.keys(c).length > 0, 'Nothing to change.');
const shiftName = pick(['DAY', 'NIGHT'] as const);
const Week = z.object({ from: day });
const Free = z.object({ day, name: shiftName, unitId: id('a ward') });
const NewShift = z.object({ staffId: id('a nurse'), unitId: id('a ward'), day, name: shiftName });

@Controller()
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Need('staff') @Get('staff') list() {
    return this.staff.list();
  }
  @Need('staff', 'edit') @Post('staff') add(@Me() me: User, @Body(new Check(Person)) b: z.infer<typeof Person>) {
    return this.staff.add(me, b);
  }
  @Need('staff', 'edit') @Patch('staff/:id') update(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Change)) b: z.infer<typeof Change>) {
    return this.staff.update(me, key, b);
  }
  @Need('staff') @Get('shifts') week(@Query(new Check(Week)) q: z.infer<typeof Week>) {
    return this.staff.week(q.from);
  }
  @Need('staff', 'edit') @Get('shifts/free') free(@Query(new Check(Free)) q: z.infer<typeof Free>) {
    return this.staff.free(q.day, q.name, q.unitId);
  }
  @Need('staff', 'edit') @Post('shifts') plan(@Me() me: User, @Body(new Check(NewShift)) b: z.infer<typeof NewShift>) {
    return this.staff.planShift(me, b);
  }
  @Need('staff', 'edit') @Delete('shifts/:id') remove(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.staff.removeShift(me, key);
  }
}
