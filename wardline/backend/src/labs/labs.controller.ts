import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { id, page, pick, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { PRIORITIES, type User } from '../entities/index.js';
import { LabsService } from './labs.service.js';

const Filter = z.object({ show: z.enum(['open', 'sign', 'all']).catch('open'), q: search, page });
const Order = z.object({ patientId: id('a patient'), doctorId: id('a doctor'), test: text('a test'), priority: pick(PRIORITIES) });
const Result = z.object({ value: z.number({ error: 'Enter the value as a number.' }).min(0, 'Use 0 or more.').max(100_000, 'That value is too high.') });
const Sign = z.object({ comment: z.string().trim().max(500, 'Keep it under 500 characters.').default('') });

@Controller('labs')
export class LabsController {
  constructor(private readonly labs: LabsService) {}

  @Need('clinical') @Get() list(@Query(new Check(Filter)) f: z.infer<typeof Filter>) {
    return this.labs.list(f);
  }
  @Need('clinical', 'edit') @Post() order(@Me() me: User, @Body(new Check(Order)) b: z.infer<typeof Order>) {
    return this.labs.order(me, b);
  }
  @Need('clinical', 'edit') @HttpCode(200) @Post(':id/advance') advance(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.labs.advance(me, key);
  }
  @Need('clinical', 'edit') @HttpCode(200) @Post(':id/result') result(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Result)) b: z.infer<typeof Result>) {
    return this.labs.result(me, key, b.value);
  }
  @Need('clinical', 'edit') @HttpCode(200) @Post(':id/sign') sign(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Sign)) b: z.infer<typeof Sign>) {
    return this.labs.sign(me, key, b.comment);
  }
}
