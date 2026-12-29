import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { email, filter, page, pick, search, text } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { type Area, AREAS, can, MATRIX, ROLES } from '../core/access.js';
import type { User } from '../gen/kerf/identity.js';
import { denied, Me, Need } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';
import { StatusService } from './status.service.js';

const Person = z.object({ role: pick(ROLES).optional(), active: z.boolean().optional() });
const NewInvite = z.object({ email, role: pick(ROLES, 'Pick a role.') });
const CompanyBody = z.object({ name: text('a name'), city: text('a city') });
const Log = z.object({ q: search, area: filter(...AREAS), target: z.string().max(100).catch(''), page });

/** Who may open a page may also read its history. */
const PAGES: Record<string, Area> = { 'work-orders': 'production', 'work-centers': 'floor', inventory: 'inventory', suppliers: 'purchasing', 'purchase-orders': 'purchasing', customers: 'sales', quotes: 'sales', orders: 'sales', invoices: 'finance' };

@ApiTags('Settings')
@Controller()
export class AdminController {
  constructor(
    private readonly peers: Peers,
    private readonly status: StatusService,
  ) {}
  @ApiOperation({ summary: 'People' }) @Answers('identity.UserList')
  @Need('admin') @Get('people') people() { return this.peers.identity.listUsers({}); }
  @ApiOperation({ summary: 'Change a role, or lock somebody out' }) @Answers('identity.User')
  @Need('admin', 'edit') @Patch('people/:id') change(@Param('id', Uuid) id: string, @Body({ schema: Person }) b: z.infer<typeof Person>) { return this.peers.identity.updateUser({ id, ...b }); }
  @ApiOperation({ summary: 'Open invitations' }) @Answers('identity.InviteList')
  @Need('admin') @Get('invites') invites() { return this.peers.identity.listInvites({}); }
  @ApiOperation({ summary: 'Invite somebody. The answer holds the link, once.' }) @Answers('identity.NewInvite', 201)
  @Need('admin', 'edit') @Post('invites') invite(@Body({ schema: NewInvite }) b: z.infer<typeof NewInvite>) { return this.peers.identity.createInvite(b); }
  @ApiOperation({ summary: 'Withdraw an invitation' })
  @Need('admin', 'edit') @Delete('invites/:id') revoke(@Param('id', Uuid) id: string) { return this.peers.identity.revokeInvite({ id }); }
  @ApiOperation({ summary: 'Change the company' }) @Answers('identity.Company')
  @Need('admin', 'edit') @Put('company') company(@Body({ schema: CompanyBody }) b: z.infer<typeof CompanyBody>) { return this.peers.identity.updateCompany({ ...b, timezone: '' }); }
  @ApiOperation({ summary: 'What each role may do' })
  @Get('roles') roles() { return { areas: AREAS, roles: ROLES.map((role) => ({ role, can: MATRIX[role] })) }; }
  @ApiOperation({ summary: 'Who did what', description: 'All of it is for admins. With a target, such as "work-orders/<id>", everybody may read it who may open that page.' }) @Answers('identity.ActivityPage')
  @Get('activity') activity(@Me() me: User, @Query({ schema: Log }) q: z.infer<typeof Log>) {
    const area = PAGES[q.target.split('/')[0]] ?? 'admin';
    if (!can(me.role, area)) throw denied();
    return this.peers.identity.listActivity(q);
  }
  @ApiOperation({ summary: 'Are all services well' })
  @Need('admin') @Get('services') services() { return this.status.all(); }
}
