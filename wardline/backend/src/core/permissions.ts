import type { AgentKind, Role } from '../entities/enums.js';

export const AREAS = ['patients', 'contacts', 'clinical', 'schedule', 'flow', 'claims', 'reports', 'staff', 'agents', 'admin'] as const;
export type Area = (typeof AREAS)[number];
export type Level = 'none' | 'view' | 'edit';

const row = (patients: Level, contacts: Level, clinical: Level, schedule: Level, flow: Level, claims: Level, reports: Level, staff: Level, agents: Level, admin: Level): Record<Area, Level> => ({ patients, contacts, clinical, schedule, flow, claims, reports, staff, agents, admin });

/** What each role may do. The settings page shows this table as it is. */
export const MATRIX: Record<Role, Record<Area, Level>> = {
  //              patients contacts clinical schedule flow    claims  reports staff   agents  admin
  ADMIN: row('edit', 'view', 'edit', 'edit', 'edit', 'edit', 'view', 'edit', 'edit', 'edit'),
  OPS: row('edit', 'view', 'none', 'edit', 'edit', 'view', 'view', 'edit', 'edit', 'view'),
  PHYSICIAN: row('edit', 'view', 'edit', 'edit', 'view', 'none', 'none', 'view', 'view', 'none'),
  NURSE: row('view', 'view', 'edit', 'view', 'edit', 'none', 'none', 'view', 'view', 'none'),
  FRONT_DESK: row('edit', 'view', 'none', 'edit', 'view', 'none', 'none', 'view', 'view', 'none'),
  BILLING: row('view', 'none', 'none', 'view', 'none', 'edit', 'view', 'none', 'view', 'none'),
  EXECUTIVE: row('view', 'none', 'none', 'view', 'view', 'view', 'view', 'view', 'view', 'none'),
};

const RANK: Record<Level, number> = { none: 0, view: 1, edit: 2 };
export const can = (role: Role, area: Area, need: Level = 'view') => RANK[MATRIX[role][area]] >= RANK[need];

/** To approve a suggestion you need the right to do the same thing by hand. */
export const AGENT_AREA: Record<AgentKind, Area> = {
  SCHEDULING: 'schedule',
  REMINDERS: 'schedule',
  CLAIMS: 'claims',
  BILLING: 'claims',
  WORKFORCE: 'staff',
  BEDS: 'flow',
};
