import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { filterId, id, pick, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { AGENT_KINDS, RUN_STATES, type User } from '../entities/index.js';
import { AgentsService } from './agents.service.js';

const schedule = z.object({ every: pick(['MANUAL', 'HOUR', 'DAY', 'WEEK']), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time.'), weekday: whole('a day', 0, 6) });
const fields = { name: text('a name', 60), about: z.string().trim().max(200), instructions: z.string().trim().max(4000, 'Keep it under 4,000 characters.'), schedule, askFirst: z.boolean(), active: z.boolean(), fileId: id('a file').nullable(), threshold: whole('a limit', 1, 90).nullable() };
const Input = z.object({ kind: pick(AGENT_KINDS), ...fields, about: fields.about.default(''), instructions: fields.instructions.default(''), askFirst: fields.askFirst.default(true), active: fields.active.default(true), fileId: fields.fileId.default(null), threshold: fields.threshold.default(null) });
const Change = z.object(fields).partial();
const Decision = z.object({ yes: z.boolean(), subject: text('a subject', 200).optional(), body: text('a text', 10_000).optional() });
const Runs = z.object({ agentId: filterId, state: z.enum(RUN_STATES).optional().catch(undefined) });
const RunId = new Check(z.coerce.number().int().min(1).max(2_147_483_647).catch(0));

@Controller()
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get('agents') list() {
    return this.agents.list();
  }
  @Get('agents/templates') templates() {
    return this.agents.templates();
  }
  @Takes(Input) @Post('agents') add(@Me() me: User, @Body(new Check(Input)) body: z.infer<typeof Input>) {
    return this.agents.add(me, body);
  }
  @Get('agents/:id') get(@Param('id', Uuid) agentId: string) {
    return this.agents.get(agentId);
  }
  @Takes(Change) @Patch('agents/:id') change(@Me() me: User, @Param('id', Uuid) agentId: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.agents.change(me, agentId, body);
  }
  @Delete('agents/:id') remove(@Me() me: User, @Param('id', Uuid) agentId: string) {
    return this.agents.remove(me, agentId);
  }
  @Post('agents/:id/run') start(@Me() me: User, @Param('id', Uuid) agentId: string) {
    return this.agents.start(me, agentId);
  }
  @Get('runs') runs(@Query(new Check(Runs)) query: z.infer<typeof Runs>) {
    return this.agents.runs(query);
  }
  @Get('runs/:id') run(@Param('id', RunId) runId: number) {
    return this.agents.run(runId);
  }
  @HttpCode(200) @Post('runs/:id/stop') stop(@Me() me: User, @Param('id', RunId) runId: number) {
    return this.agents.stop(me, runId);
  }
  /** What agents may not do without a person. */
  @Get('approvals') approvals() {
    return this.agents.approvals({ state: 'WAITING' });
  }
  @Takes(Decision) @HttpCode(200) @Post('approvals/:id') decide(@Me() me: User, @Param('id', Uuid) approvalId: string, @Body(new Check(Decision)) { yes, ...edit }: z.infer<typeof Decision>) {
    return this.agents.decide(me, approvalId, yes, edit);
  }
}
