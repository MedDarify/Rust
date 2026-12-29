export const ROLES = ['ADMIN', 'OPS', 'PHYSICIAN', 'NURSE', 'FRONT_DESK', 'BILLING', 'EXECUTIVE'] as const;
export type Role = (typeof ROLES)[number];

export const LOCATION_KINDS = ['HOSPITAL', 'CLINIC'] as const;
export type LocationKind = (typeof LOCATION_KINDS)[number];

export const STAFF_KINDS = ['DOCTOR', 'NURSE', 'TECHNICIAN', 'FRONT_DESK'] as const;
export type StaffKind = (typeof STAFF_KINDS)[number];

export const SEXES = ['FEMALE', 'MALE', 'OTHER'] as const;
export type Sex = (typeof SEXES)[number];

export const VISIT_STATUSES = ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT', 'DONE', 'CANCELLED', 'NO_SHOW'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const WAIT_STATUSES = ['WAITING', 'BOOKED', 'REMOVED'] as const;
export type WaitStatus = (typeof WAIT_STATUSES)[number];

export const PRIORITIES = ['ROUTINE', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const BED_STATUSES = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'MAINTENANCE'] as const;
export type BedStatus = (typeof BED_STATUSES)[number];

export const DISCHARGE_STEPS = ['NOT_PLANNED', 'FORMS_PENDING', 'RIDE_PENDING', 'READY'] as const;
export type DischargeStep = (typeof DISCHARGE_STEPS)[number];

export const LAB_STATUSES = ['ORDERED', 'COLLECTED', 'IN_LAB', 'RESULTED', 'SIGNED'] as const;
export type LabStatus = (typeof LAB_STATUSES)[number];

export const CLAIM_STATUSES = ['DRAFT', 'SUBMITTED', 'DENIED', 'APPEALED', 'PAID'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const AGENT_KIND_LIST = ['SCHEDULING', 'REMINDERS', 'CLAIMS', 'BILLING', 'WORKFORCE', 'BEDS'] as const;
export type AgentKind = (typeof AGENT_KIND_LIST)[number];

export const SUGGESTION_STATUSES = ['WAITING', 'APPROVED', 'DISMISSED', 'EXPIRED'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
