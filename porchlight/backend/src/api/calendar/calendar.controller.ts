import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { at, addDays } from '../../core/time.js';
import { Public } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { day, id, moment, pick, text, whole } from '../common/fields.js';
import { Check, Uuid, wrong } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { VISIT_STATES } from '../entities/people.js';
import { CalendarService } from './calendar.service.js';

const Range = z.object({ from: day, to: day });
const minutes = whole('how long it takes', 15, 480);
const Add = z.object({ personId: id('a person'), title: text('what the visit is about'), place: z.string().trim().max(160).default(''), start: moment, minutes: minutes.default(45) });
const Change = z.object({ title: text('what the visit is about'), place: z.string().trim().max(160), start: moment, minutes, state: pick(VISIT_STATES) }).partial();
const Reply = z.object({ coming: z.boolean() });

@Controller('visits')
export class CalendarController {
  constructor(
    private readonly calendar: CalendarService,
    private readonly desk: Desk,
  ) {}

  /** All visits from one day to another, both included. */
  @Get() async list(@Query(new Check(Range)) { from, to }: z.infer<typeof Range>) {
    if (to < from || addDays(from, 62) < to) throw wrong('Ask for at most two months.');
    const { timezone: tz } = await this.desk.shop();
    return this.calendar.list(at(from, 0, tz), new Date(at(addDays(to, 1), 0, tz).getTime() - 1));
  }
  @Takes(Add) @Post() add(@Body(new Check(Add)) body: z.infer<typeof Add>) {
    return this.calendar.add(body);
  }
  /** Moves a visit, or changes what it says. Send only what changes. */
  @Takes(Change) @Patch(':id') change(@Param('id', Uuid) id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.calendar.change(id, body);
  }
}

/** For the person who gets the visit. The link in the reminder holds the secret. */
@Public()
@Controller('visit-links')
export class VisitLinkController {
  constructor(private readonly calendar: CalendarService) {}
  @Get(':token') page(@Param('token') token: string) {
    return this.calendar.page(token);
  }
  @Takes(Reply) @HttpCode(200) @Post(':token') reply(@Param('token') token: string, @Body(new Check(Reply)) body: z.infer<typeof Reply>) {
    return this.calendar.reply(token, body.coming);
  }
}
