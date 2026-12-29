import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Takes } from '../common/docs.js';
import { email, page, pick, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { KINDS } from '../entities/people.js';
import { PeopleService } from './people.service.js';

const SHOWS = ['ALL', 'WAITING', 'NEW', 'CUSTOMER', 'ALONE'] as const;
const Find = z.object({ q: search, show: z.enum(SHOWS).catch('ALL'), page });
const contact = {
  phone: z.string().trim().refine((t) => t === '' || t.replace(/\D/g, '').length >= 7, 'Enter the whole phone number.').refine((t) => t.length <= 30, 'That number is too long.'),
  email: z.union([z.literal(''), email], { error: 'Enter an email address like name@example.com.' }),
  address: z.string().trim().max(160),
  want: z.string().trim().max(300),
};
const Add = z.object({ name: text('a name', 80), phone: contact.phone.default(''), email: contact.email.default(''), address: contact.address.default(''), want: contact.want.default('') });
const Change = z.object({
  name: text('a name', 80), ...contact, kind: pick(KINDS), step: z.string().trim().max(160), leaveAlone: z.boolean(),
  /** false: somebody of the shop called this person. */
  waiting: z.boolean(),
  facts: z.array(z.object({ label: text('a label', 40), value: text('a value', 160) })).max(20),
}).partial();

@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get() list(@Query(new Check(Find)) { q, show, page }: z.infer<typeof Find>) {
    return this.people.list(q, show, page);
  }
  @Takes(Add) @Post() add(@Body(new Check(Add)) body: z.infer<typeof Add>) {
    return this.people.add(body);
  }
  @Get(':id') one(@Param('id', Uuid) id: string) {
    return this.people.one(id);
  }
  /** Send only what changes. */
  @Takes(Change) @Patch(':id') change(@Param('id', Uuid) id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.people.change(id, body);
  }
  @Delete(':id') remove(@Param('id', Uuid) id: string) {
    return this.people.remove(id);
  }
}
