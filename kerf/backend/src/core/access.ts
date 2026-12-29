export const ROLES = ['ADMIN', 'PLANNER', 'OPERATOR', 'BUYER', 'QUALITY', 'SALES', 'FINANCE'] as const;
export type Role = (typeof ROLES)[number];
export const AREAS = ['production', 'floor', 'inventory', 'purchasing', 'quality', 'sales', 'finance', 'analytics', 'agents', 'admin'] as const;
export type Area = (typeof AREAS)[number];
export type Level = 'none' | 'view' | 'edit';

const row = (...levels: Level[]) => Object.fromEntries(AREAS.map((a, i) => [a, levels[i]])) as Record<Area, Level>;
/** What each role may do. The settings page shows this table as it is. */
export const MATRIX: Record<Role, Record<Area, Level>> = {
  //            production floor  inventory purchasing quality sales  finance analytics agents admin
  ADMIN: row('edit', 'edit', 'edit', 'edit', 'edit', 'edit', 'edit', 'view', 'edit', 'edit'),
  PLANNER: row('edit', 'edit', 'edit', 'view', 'edit', 'view', 'none', 'view', 'edit', 'none'),
  OPERATOR: row('view', 'edit', 'view', 'none', 'view', 'none', 'none', 'none', 'none', 'none'),
  BUYER: row('view', 'view', 'edit', 'edit', 'view', 'none', 'none', 'view', 'edit', 'none'),
  QUALITY: row('view', 'edit', 'view', 'none', 'edit', 'none', 'none', 'view', 'edit', 'none'),
  SALES: row('view', 'view', 'view', 'none', 'none', 'edit', 'view', 'view', 'view', 'none'),
  FINANCE: row('view', 'none', 'view', 'view', 'none', 'view', 'edit', 'view', 'view', 'none'),
};
const RANK: Record<Level, number> = { none: 0, view: 1, edit: 2 };
export const isRole = (text: string): text is Role => (ROLES as readonly string[]).includes(text);
export const can = (role: string, area: Area, need: Level = 'view') => isRole(role) && RANK[MATRIX[role][area]] >= RANK[need];

export const AGENTS = ['SCHEDULER', 'BUYER', 'QUALITY', 'MAINTENANCE', 'ESTIMATOR'] as const;
export type AgentKind = (typeof AGENTS)[number];
/** To approve a suggestion you need the right to do the same thing by hand. */
export const AGENT_AREA: Record<AgentKind, Area> = { SCHEDULER: 'production', BUYER: 'purchasing', QUALITY: 'quality', MAINTENANCE: 'floor', ESTIMATOR: 'sales' };
