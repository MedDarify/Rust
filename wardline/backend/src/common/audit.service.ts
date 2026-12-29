import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Area } from '../core/permissions.js';
import { type AgentKind, AuditLog } from '../entities/index.js';

/** Who makes a change. `agent` is set when a person approved an agent's suggestion. */
export type Who = { name: string; agent?: AgentKind };

@Injectable()
export class AuditService {
  /** Written in the same transaction as the change, so there is never one without the other. */
  async log(manager: EntityManager, who: Who, area: Area, action: string, detail = '', target: string | null = null) {
    await manager.insert(AuditLog, { actor: who.name, agent: who.agent ?? null, area, action, detail, target });
  }
}
