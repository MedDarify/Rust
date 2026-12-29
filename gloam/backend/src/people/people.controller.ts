import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Admin, Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { email, like, page, pick, search, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { PLAN_IDS, ROLES, type User } from '../entities/index.js';
import { PeopleService } from './people.service.js';

const NewInvite = z.object({ email, role: pick(ROLES).default('MEMBER') });
const Change = z.object({ role: pick(ROLES), active: z.boolean() }).partial();
const Settings = z.object({ name: text('a name', 60), timezone: text('a time zone'), plan: pick(PLAN_IDS) }).partial();
const Log = z.object({ page, q: search });

@Controller()
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get('people') list(@Me() me: User) {
    return this.people.list(me);
  }
  @Admin() @Takes(Change) @Patch('people/:id') change(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.people.change(me, id, body);
  }
  @Admin() @Takes(NewInvite) @Post('invites') invite(@Me() me: User, @Body(new Check(NewInvite)) body: z.infer<typeof NewInvite>) {
    return this.people.invite(me, body.email, body.role);
  }
  @Admin() @Delete('invites/:id') withdraw(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.people.withdraw(me, id);
  }
  @Admin() @Takes(Settings) @Patch('workspace') settings(@Me() me: User, @Body(new Check(Settings)) body: z.infer<typeof Settings>) {
    return this.people.changeWorkspace(me, body);
  }
  @Get('plans') plans() {
    return this.people.plans();
  }
  @Admin() @Get('audit') audit(@Query(new Check(Log)) { page: n, q }: z.infer<typeof Log>) {
    return this.people.audit(n, q && like(q));
  }
}
