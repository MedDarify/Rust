import type { ClaimStatus } from '../entities/enums.js';
import { DAY } from './time.js';

export const PAYERS = ['Meridian Mutual', 'Blue Harbor', 'Public plan', 'Northlight Health', 'Self-pay'] as const;
/** Patients who pay for themselves have no insurer that could refuse. */
export const canDeny = (payer: string) => payer !== 'Self-pay';

export const DENIALS = {
  'Missing authorization': 'The visit was urgent and the authorization was requested the same day. The request and the visit record are attached.',
  'Coding does not match': 'The service code was checked against the visit record and is correct. The record that shows the service is attached.',
  'Filed too late': 'The claim was sent within the filing window. The first submission receipt is attached.',
  'Coverage ended': 'Coverage was checked at check-in and was active on the day of the visit. The eligibility answer is attached.',
  'Looks like a duplicate': 'This is a separate visit on another day. Both visit records are attached.',
} as const;
export type DenialReason = keyof typeof DENIALS;
export const DENIAL_REASONS = Object.keys(DENIALS) as [DenialReason, ...DenialReason[]];

/** Days a payer gives to answer a denial. */
export const APPEAL_DAYS = 30;

const NEXT: Record<ClaimStatus, ClaimStatus[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['PAID', 'DENIED'],
  DENIED: ['APPEALED'],
  APPEALED: ['PAID', 'DENIED'],
  PAID: [],
};
export const canMoveClaim = (from: ClaimStatus, to: ClaimStatus) => NEXT[from].includes(to);

export function appealDraft(c: { reason: string; service: string; number: string; day: string; amount: string }) {
  const why = DENIALS[c.reason as DenialReason] ?? 'The visit record that supports the claim is attached.';
  return `We ask you to look again at claim ${c.number} for ${c.service} on ${c.day}, ${c.amount}.\n\nYou denied it with the reason "${c.reason}". ${why}\n\nPlease pay the claim or tell us in writing what is still missing.`;
}

export const BUCKETS = ['0 to 30 days', '31 to 60 days', '61 to 90 days', 'Over 90 days'] as const;
/** Which age group an unpaid claim is in. */
export function bucketOf(since: Date, now: Date) {
  const days = Math.floor((now.getTime() - since.getTime()) / DAY);
  return days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
}
