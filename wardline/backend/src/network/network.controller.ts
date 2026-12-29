import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { email, id, page, pick, search, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { AREAS } from '../core/permissions.js';
import { LOCATION_KINDS, ROLES, type User } from '../entities/index.js';
import { NetworkService } from './network.service.js';

const Change = z.object({ name: text('a name for the network'), timezone: text('a time zone') });
const NewLocation = z.object({ name: text('a name'), kind: pick(LOCATION_KINDS) });
const NewDepartment = z.object({ name: text('a name') });
const NewUnit = z.object({ name: text('a name'), code: text('a short code', 6).toUpperCase(), locationId: id('a location'), departmentId: id('a department'), beds: whole('the number of beds', 1, 80), nurseRatio: whole('the number of patients', 1, 20) });
const NewInvite = z.object({ email, role: pick(ROLES) });
const UserChange = z.object({ role: pick(ROLES).optional(), active: z.boolean().optional() }).refine((c) => c.role !== undefined || c.active !== undefined, 'Nothing to change.');
const LogFilter = z.object({ q: search, area: z.enum(['', ...AREAS]).catch(''), agents: z.stringbool().catch(false), page });

@Controller()
export class NetworkController {
  constructor(private readonly network: NetworkService) {}

  @Get('lists') lists() {
    return this.network.lists();
  }
  @Get('roles') roles() {
    return this.network.roles();
  }
  @Need('admin', 'edit') @Patch('network') update(@Me() me: User, @Body(new Check(Change)) b: z.infer<typeof Change>) {
    return this.network.update(me, b.name, b.timezone);
  }
  @Need('admin', 'edit') @Post('locations') addLocation(@Me() me: User, @Body(new Check(NewLocation)) b: z.infer<typeof NewLocation>) {
    return this.network.addLocation(me, b);
  }
  @Need('admin', 'edit') @Post('departments') addDepartment(@Me() me: User, @Body(new Check(NewDepartment)) b: z.infer<typeof NewDepartment>) {
    return this.network.addDepartment(me, b.name);
  }
  @Need('admin', 'edit') @Post('units') addUnit(@Me() me: User, @Body(new Check(NewUnit)) b: z.infer<typeof NewUnit>) {
    return this.network.addUnit(me, b);
  }
  @Need('admin') @Get('users') users() {
    return this.network.users();
  }
  @Need('admin', 'edit') @Patch('users/:id') updateUser(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(UserChange)) b: z.infer<typeof UserChange>) {
    return this.network.updateUser(me, id, b);
  }
  @Need('admin', 'edit') @Post('invites') invite(@Me() me: User, @Body(new Check(NewInvite)) b: z.infer<typeof NewInvite>) {
    return this.network.invite(me, b);
  }
  @Need('admin', 'edit') @Delete('invites/:id') cancelInvite(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.network.cancelInvite(me, id);
  }
  @Need('admin') @Get('log') log(@Query(new Check(LogFilter)) f: z.infer<typeof LogFilter>) {
    return this.network.log(f);
  }
}
