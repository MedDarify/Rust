import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { cents, filter, note, pick, text } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { AGENT_AREA, AGENTS, type AgentKind, can } from '../core/access.js';
import type { User } from '../gen/kerf/identity.js';
import { denied, Me, Need } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';

const Suggestions = z.object({ status: filter('PENDING', 'DECIDED').transform((s) => s || 'PENDING'), agent: filter(...AGENTS) });
const Decision = z.object({ approve: z.boolean({ error: 'Say yes or no.' }), reason: note(300) });
const Rule = z.object({ enabled: z.boolean(), automatic: z.boolean(), limit: cents('the limit', 0) });
const Question = z.object({ text: text('a question', 300) });

@ApiTags('Agents')
@Controller('agents')
export class AgentsController {
  constructor(private readonly peers: Peers) {}
  @ApiOperation({ summary: 'What the agents suggest' }) @Answers('agents.SuggestionList')
  @Need('agents') @Get('suggestions') suggestions(@Query({ schema: Suggestions }) q: z.infer<typeof Suggestions>) { return this.peers.agents.listSuggestions(q); }
  @ApiOperation({ summary: 'Approve or reject', description: 'You need the right to do the same thing by hand.' }) @Answers('agents.Suggestion')
  @Need('agents', 'edit') @HttpCode(200) @Post('suggestions/:id/decide') async decide(@Me() me: User, @Param('id', Uuid) id: string, @Body({ schema: Decision }) b: z.infer<typeof Decision>) {
    const { agent } = await this.peers.agents.getSuggestion({ id });
    if (!can(me.role, AGENT_AREA[agent as AgentKind], 'edit')) throw denied();
    return this.peers.agents.decide({ id, ...b });
  }
  @ApiOperation({ summary: 'The agents and their limits' }) @Answers('agents.AgentList')
  @Need('agents') @Get() list() { return this.peers.agents.listAgents({}); }
  @ApiOperation({ summary: 'Look for new suggestions now' }) @Answers('agents.SuggestionList')
  @Need('agents', 'edit') @HttpCode(200) @Post('look') look() { return this.peers.agents.look({}); }
  @ApiOperation({ summary: 'Switch an agent on or off, or let it act alone up to a limit' }) @Answers('agents.Agent')
  @Need('admin', 'edit') @Put(':kind') save(@Param('kind', { schema: pick(AGENTS) }) kind: AgentKind, @Body({ schema: Rule }) b: z.infer<typeof Rule>) { return this.peers.agents.saveAgent({ kind, ...b }); }
  @ApiOperation({ summary: 'Ask about the factory' }) @Answers('agents.Answer')
  @Need('agents') @HttpCode(200) @Post('ask') ask(@Body({ schema: Question }) b: z.infer<typeof Question>) { return this.peers.agents.ask(b); }
}
