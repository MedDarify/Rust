import type { VisitStatus } from '../entities/enums.js';

/** What can be booked: how long it takes and what it costs. The codes are made up for this app. */
export const VISIT_KINDS = [
  { name: 'New patient', minutes: 40, code: 'V-140', cents: 24_500 },
  { name: 'Follow-up', minutes: 20, code: 'V-120', cents: 13_200 },
  { name: 'Annual physical', minutes: 40, code: 'V-150', cents: 21_000 },
  { name: 'Consult', minutes: 30, code: 'V-130', cents: 18_800 },
  { name: 'Post-op check', minutes: 20, code: 'V-122', cents: 9_600 },
  { name: 'ECG', minutes: 20, code: 'D-210', cents: 7_800 },
  { name: 'Echocardiogram', minutes: 40, code: 'D-240', cents: 64_000 },
  { name: 'Procedure', minutes: 60, code: 'P-310', cents: 88_000 },
] as const;
export const visitKind = (name: string) => VISIT_KINDS.find((k) => k.name === name);

const NEXT: Record<VisitStatus, VisitStatus[]> = {
  BOOKED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['IN_VISIT', 'CONFIRMED', 'CANCELLED'],
  IN_VISIT: ['DIAGNOSTICS', 'CHECKOUT', 'CHECKED_IN'],
  DIAGNOSTICS: ['IN_VISIT', 'CHECKOUT'],
  CHECKOUT: ['DONE', 'IN_VISIT'],
  DONE: [],
  CANCELLED: ['BOOKED'],
  NO_SHOW: ['BOOKED', 'CHECKED_IN'],
};
export const canMove = (from: VisitStatus, to: VisitStatus) => NEXT[from].includes(to);
export const nextSteps = (from: VisitStatus) => NEXT[from];

/** A visit in one of these takes up the doctor's time. */
export const TAKES_TIME: VisitStatus[] = ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT', 'DONE'];
/** The patient is in the building. */
export const INSIDE: VisitStatus[] = ['CHECKED_IN', 'IN_VISIT', 'DIAGNOSTICS', 'CHECKOUT'];

type Times = { checkedInAt: Date | null; visitAt: Date | null; diagnosticsAt: Date | null; checkoutAt: Date | null; doneAt: Date | null; cancelledAt: Date | null };

/** The times to write when a visit moves. Going back clears what had not happened after all. */
export function stamps(from: VisitStatus, to: VisitStatus, now: Date): Partial<Times> {
  switch (to) {
    case 'BOOKED':
      return { cancelledAt: null };
    case 'CONFIRMED':
      return { checkedInAt: null };
    case 'CHECKED_IN':
      return from === 'IN_VISIT' ? { visitAt: null } : { checkedInAt: now, cancelledAt: null };
    case 'IN_VISIT':
      return from === 'CHECKED_IN' ? { visitAt: now } : { checkoutAt: null };
    case 'DIAGNOSTICS':
      return { diagnosticsAt: now };
    case 'CHECKOUT':
      return { checkoutAt: now };
    case 'DONE':
      return { doneAt: now };
    case 'CANCELLED':
      return { cancelledAt: now };
    case 'NO_SHOW':
      return {};
  }
}
