import { Controller } from '@nestjs/common';
import type { Id, Text } from '../gen/kerf/common.js';
import { type AgentsController as Contract, AgentsControllerMethods } from '../gen/kerf/agents.js';
import type * as pb from '../gen/kerf/agents.js';
import { AgentsService } from './agents.service.js';
import { AskService } from './ask.service.js';

@Controller()
@AgentsControllerMethods()
export class AgentsController implements Contract {
  constructor(
    private readonly agents: AgentsService,
    private readonly asking: AskService,
  ) {}
  listSuggestions(q: pb.SuggestionQuery) { return this.agents.listSuggestions(q); }
  getSuggestion(q: Id) { return this.agents.getSuggestion(q); }
  decide(q: pb.DecideRequest) { return this.agents.decide(q); }
  listAgents() { return this.agents.listAgents(); }
  saveAgent(q: pb.SaveAgentRequest) { return this.agents.saveAgent(q); }
  look() { return this.agents.look(); }
  ask(q: Text) { return this.asking.ask(q); }
}
