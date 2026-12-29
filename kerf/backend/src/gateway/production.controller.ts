import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { day, filter, id, moment, note, page, pick, search, text, whole } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { Need } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';

const Orders = z.object({ q: search, status: filter('OPEN', 'LATE', 'PLANNED', 'RELEASED', 'RUNNING', 'HOLD', 'DONE', 'CANCELLED'), page });
const NewOrder = z.object({ sku: text('a product', 40), qty: whole('the quantity', 1, 5000), due: day, priority: pick(['LOW', 'NORMAL', 'HIGH', 'RUSH']).default('NORMAL'), customer: note(120) });
const Move = z.object({ action: pick(['RELEASE', 'HOLD', 'RESUME', 'CANCEL']), reason: note(200) });
const Report = z.object({ good: whole('the good parts', 0, 100_000), scrap: whole('the scrap', 0, 100_000), finish: z.boolean().default(false) });
const State = z.object({ state: pick(['DOWN', 'IDLE']), reason: note(120) });
const Plan = z.object({ from: z.string().catch(''), days: z.coerce.number().int().min(1).max(21).catch(7) });
const MoveStep = z.object({ centerId: id('a machine'), start: moment });
const Record = z.object({ values: z.array(z.number({ error: 'Enter a value for every measurement.' })).min(1).max(30) });
const Defect = z.object({ workOrderId: id('a work order'), title: text('what is wrong'), detail: note(1000), qty: whole('how many parts', 1, 100_000), severity: pick(['MINOR', 'MAJOR']) });
const Close = z.object({ disposition: pick(['REWORK', 'SCRAP', 'USE_AS_IS', 'RETURN'], 'Decide what happens to the parts.') });
const Fault = z.object({ centerId: id('a machine'), title: text('what is wrong'), detail: note(1000), severity: pick(['LOW', 'NORMAL', 'HIGH']) });
const Step = z.object({ action: pick(['START', 'DONE']) });
const Pending = z.object({ status: filter('PENDING', 'PASSED', 'FAILED') });
const OpenClosed = z.object({ status: filter('OPEN', 'CLOSED') });
const OpenDone = z.object({ status: filter('OPEN', 'DONE') });

@Controller()
export class ProductionController {
  constructor(private readonly peers: Peers) {}

  @ApiTags('Shop floor') @ApiOperation({ summary: 'All machines and what they do now' }) @Answers('production.Floor')
  @Need('floor') @Get('floor') floor() { return this.peers.production.getFloor({}); }
  @ApiTags('Shop floor') @ApiOperation({ summary: 'One machine' }) @Answers('production.WorkCenterDetail')
  @Need('floor') @Get('work-centers/:id') center(@Param('id', Uuid) wid: string) { return this.peers.production.getWorkCenter({ id: wid }); }
  @ApiTags('Shop floor') @ApiOperation({ summary: 'A machine stopped, or works again' }) @Answers('production.WorkCenter')
  @Need('floor', 'edit') @HttpCode(200) @Post('work-centers/:id/state') state(@Param('id', Uuid) wid: string, @Body({ schema: State }) b: z.infer<typeof State>) { return this.peers.production.setWorkCenterState({ id: wid, ...b }); }

  @ApiTags('Work orders') @ApiOperation({ summary: 'Work orders' }) @Answers('production.WorkOrderPage')
  @Need('production') @Get('work-orders') orders(@Query({ schema: Orders }) q: z.infer<typeof Orders>) { return this.peers.production.listWorkOrders(q); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'One work order with its steps, costs, material and quality' }) @Answers('production.WorkOrderDetail')
  @Need('production') @Get('work-orders/:id') order(@Param('id', Uuid) wid: string) { return this.peers.production.getWorkOrder({ id: wid }); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'Plan a new work order' }) @Answers('production.WorkOrder', 201)
  @Need('production', 'edit') @Post('work-orders') create(@Body({ schema: NewOrder }) b: z.infer<typeof NewOrder>) { return this.peers.production.createWorkOrder(b); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'Release, hold, resume or cancel', description: 'RELEASE reserves the material in the supply service. When that fails, nothing changes.' }) @Answers('production.WorkOrder')
  @Need('production', 'edit') @HttpCode(200) @Post('work-orders/:id/move') move(@Param('id', Uuid) wid: string, @Body({ schema: Move }) b: z.infer<typeof Move>) { return this.peers.production.moveWorkOrder({ id: wid, ...b }); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'Start a step on its machine' }) @Answers('production.Operation')
  @Need('floor', 'edit') @HttpCode(200) @Post('operations/:id/start') start(@Param('id', Uuid) oid: string) { return this.peers.production.startOperation({ id: oid }); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'Report good and scrapped parts' }) @Answers('production.Operation')
  @Need('floor', 'edit') @HttpCode(200) @Post('operations/:id/report') report(@Param('id', Uuid) oid: string, @Body({ schema: Report }) b: z.infer<typeof Report>) { return this.peers.production.reportOperation({ id: oid, ...b }); }
  @ApiTags('Work orders') @ApiOperation({ summary: 'What can be made, and how' }) @Answers('production.RoutingList')
  @Need('production') @Get('routings') routings() { return this.peers.production.listRoutings({}); }

  @ApiTags('Schedule') @ApiOperation({ summary: 'The plan of all machines' }) @Answers('production.Schedule')
  @Need('production') @Get('schedule') schedule(@Query({ schema: Plan }) q: z.infer<typeof Plan>) { return this.peers.production.getSchedule(q); }
  @ApiTags('Schedule') @ApiOperation({ summary: 'Move a step to another time or machine' }) @Answers('production.Operation')
  @Need('production', 'edit') @HttpCode(200) @Post('operations/:id/move') moveStep(@Param('id', Uuid) oid: string, @Body({ schema: MoveStep }) b: z.infer<typeof MoveStep>) { return this.peers.production.moveOperation({ id: oid, ...b }); }

  @ApiTags('Quality') @ApiOperation({ summary: 'Inspections' }) @Answers('production.InspectionList')
  @Need('quality') @Get('inspections') inspections(@Query({ schema: Pending }) q: z.infer<typeof Pending>) { return this.peers.production.listInspections(q); }
  @ApiTags('Quality') @ApiOperation({ summary: 'Enter measurements', description: 'The last inspection of an order finishes it: the parts go into stock.' }) @Answers('production.Inspection')
  @Need('quality', 'edit') @HttpCode(200) @Post('inspections/:id/record') record(@Param('id', Uuid) iid: string, @Body({ schema: Record }) b: z.infer<typeof Record>) { return this.peers.production.recordInspection({ id: iid, ...b }); }
  @ApiTags('Quality') @ApiOperation({ summary: 'Quality reports' }) @Answers('production.NcrList')
  @Need('quality') @Get('ncrs') ncrs(@Query({ schema: OpenClosed }) q: z.infer<typeof OpenClosed>) { return this.peers.production.listNcrs(q); }
  @ApiTags('Quality') @ApiOperation({ summary: 'Report bad parts' }) @Answers('production.Ncr', 201)
  @Need(['quality', 'floor'], 'edit') @Post('ncrs') openNcr(@Body({ schema: Defect }) b: z.infer<typeof Defect>) { return this.peers.production.openNcr(b); }
  @ApiTags('Quality') @ApiOperation({ summary: 'Decide what happens to the parts' }) @Answers('production.Ncr')
  @Need('quality', 'edit') @HttpCode(200) @Post('ncrs/:id/close') closeNcr(@Param('id', Uuid) nid: string, @Body({ schema: Close }) b: z.infer<typeof Close>) { return this.peers.production.closeNcr({ id: nid, ...b }); }

  @ApiTags('Maintenance') @ApiOperation({ summary: 'Maintenance tickets' }) @Answers('production.TicketList')
  @Need('floor') @Get('tickets') tickets(@Query({ schema: OpenDone }) q: z.infer<typeof OpenDone>) { return this.peers.production.listTickets(q); }
  @ApiTags('Maintenance') @ApiOperation({ summary: 'Report a fault' }) @Answers('production.Ticket', 201)
  @Need('floor', 'edit') @Post('tickets') openTicket(@Body({ schema: Fault }) b: z.infer<typeof Fault>) { return this.peers.production.openTicket(b); }
  @ApiTags('Maintenance') @ApiOperation({ summary: 'Start or finish a repair' }) @Answers('production.Ticket')
  @Need('floor', 'edit') @HttpCode(200) @Post('tickets/:id/move') moveTicket(@Param('id', Uuid) tid: string, @Body({ schema: Step }) b: z.infer<typeof Step>) { return this.peers.production.moveTicket({ id: tid, action: b.action, reason: '' }); }
}
