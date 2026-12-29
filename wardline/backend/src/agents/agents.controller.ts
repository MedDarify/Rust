import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { page, pick, text } from '../common/fields.js';
import { Check, missing, Uuid } from '../common/problem.js';
import { AGENT_KIND_LIST, type AgentKind, type User } from '../entities/index.js';
import { AgentsService } from './agents.service.js';
import { AskService } from './ask.service.js';

const Filter = z.object({ show: z.enum(['waiting', 'done']).catch('waiting'), agent: pick(AGENT_KIND_LIST).optional().catch(undefined), page });
const Change = z.object({ on: z.boolean().optional(), limit: z.coerce.number().int().optional() }).refine((c) => c.on !== undefined || c.limit !== undefined, 'Nothing to change.');
const Approve = z.object({ text: text('a text', 4000).optional() });
const Dismiss = z.object({ reason: text('a reason', 300) });
const Question = z.object({ question: text('a question', 300) });

@Controller()
export class AgentsController {
  constructor(
    private readonly agents: AgentsService,
    private readonly asker: AskService,
  ) {}

  @Need('agents') @Get('agents') all() {
    return this.agents.agents();
  }
  @Need('agents', 'edit') @HttpCode(200) @Post('agents/run') run() {
    return this.agents.run();
  }
  @Need('agents', 'edit') @Patch('agents/:kind') change(@Me() me: User, @Param('kind') kind: string, @Body(new Check(Change)) b: z.infer<typeof Change>) {
    if (!AGENT_KIND_LIST.includes(kind as AgentKind)) throw missing('agent');
    return this.agents.change(me, kind as AgentKind, b);
  }
  @Need('agents') @Get('suggestions') list(@Me() me: User, @Query(new Check(Filter)) f: z.infer<typeof Filter>) {
    return this.agents.list(me, f);
  }
  @Need('agents') @Get('suggestions/:id') one(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.agents.one(me, id);
  }
  // Who may decide depends on the agent, so the service checks it.
  @Need('agents') @HttpCode(200) @Post('suggestions/:id/approve') approve(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(Approve)) b: z.infer<typeof Approve>) {
    return this.agents.approve(me, id, b.text);
  }
  @Need('agents') @HttpCode(200) @Post('suggestions/:id/dismiss') dismiss(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(Dismiss)) b: z.infer<typeof Dismiss>) {
    return this.agents.dismiss(me, id, b.reason);
  }
  @HttpCode(200) @Post('ask') ask(@Me() me: User, @Body(new Check(Question)) b: z.infer<typeof Question>) {
    return this.asker.ask(me, b.question);
  }
}
