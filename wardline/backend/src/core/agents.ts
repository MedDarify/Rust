/**
 * The agents. Each one is a plain function: it gets numbers from the database and returns
 * suggestions. Nothing here changes data. A person approves, and the change then runs through
 * the same code as when somebody does it by hand (src/agents/apply.service.ts).
 */
import type { AgentKind } from '../entities/enums.js';
import { appealDraft } from './claims.js';
import { claimNo, plural, usd } from './money.js';
import { firstSlot, type Busy, type Hours } from './slots.js';
import { clock, DAY, dayName, dayOf, HOUR, MINUTE } from './time.js';
import { visitKind } from './visits.js';

export type { AgentKind };
export type Action =
  | { type: 'book'; waitlistId: string; doctorId: string; startsAt: string }
  | { type: 'remind'; appointmentIds: string[] }
  | { type: 'appeal'; claimId: string; text: string }
  | { type: 'submit'; claimIds: string[] }
  | { type: 'shift'; staffId: string; unitId: string; startsAt: string; endsAt: string }
  | { type: 'clean'; bedId: string };

type Tone = 'plain' | 'good' | 'warn' | 'bad';
export type Bar = { label: string; value: number; text?: string; tone?: Tone };
export type Body = {
  /** Short facts at the top. */
  facts: { label: string; value: string; tone?: Tone }[];
  /** Why the agent suggests it, with the numbers it looked at. */
  reasons: { title: string; text: string; source: string; bars?: Bar[] }[];
  /** What happens after "Approve". */
  steps: { title: string; text: string }[];
  /** What else it looked at and why it did not pick that. */
  options: { title: string; text: string }[];
  /** A text the agent wrote, to read before it goes out. */
  draft?: string;
};
export type Draft = { agent: AgentKind; key: string; title: string; summary: string; body: Body; action: Action; costCents?: number; decideBy?: Date };

export const AGENTS: Record<AgentKind, { name: string; about: string; limit: { label: string; unit: string; min: number; max: number; start: number } }> = {
  SCHEDULING: { name: 'Scheduling', about: 'Finds free times for people on the waitlist', limit: { label: 'Look this many days ahead', unit: 'days', min: 1, max: 14, start: 5 } },
  REMINDERS: { name: 'Reminders', about: 'Reminds people who have not confirmed tomorrow’s visit', limit: { label: 'Most reminders at once', unit: 'reminders', min: 5, max: 200, start: 60 } },
  CLAIMS: { name: 'Claims', about: 'Writes appeals for denied claims', limit: { label: 'Skip claims under', unit: 'dollars', min: 0, max: 1000, start: 100 } },
  BILLING: { name: 'Billing', about: 'Finds finished visits that nobody has billed yet', limit: { label: 'Wait this long after the visit', unit: 'days', min: 1, max: 14, start: 3 } },
  WORKFORCE: { name: 'Workforce', about: 'Spots shifts with too few nurses', limit: { label: 'Most hours a nurse may work in a week', unit: 'hours', min: 24, max: 60, start: 48 } },
  BEDS: { name: 'Beds', about: 'Puts the right bed first in the cleaning line', limit: { label: 'Act when a ward is this full', unit: 'percent', min: 50, max: 100, start: 80 } },
};
export const AGENT_KINDS = Object.keys(AGENTS) as AgentKind[];

/* Scheduling */

export type Doctor = Hours & { id: string; name: string; departmentId: string; busy: Busy[] };
export type Waiting = { id: string; patient: string; departmentId: string; department: string; doctorId: string | null; kind: string; urgent: boolean; since: Date };

export function scheduling(waiting: Waiting[], doctors: Doctor[], days: number, now: Date, tz: string, max = 4): Draft[] {
  const today = dayOf(now, tz);
  // Someone has to approve, and the patient has to get here.
  const soonest = new Date(now.getTime() + 3 * HOUR);
  const line = [...waiting].sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.since.getTime() - b.since.getTime());
  const taken = new Map<string, Busy[]>(doctors.map((d) => [d.id, [...d.busy]]));
  const drafts: Draft[] = [];
  for (const w of line) {
    if (drafts.length >= max) break;
    const minutes = visitKind(w.kind)?.minutes ?? 20;
    const found = doctors
      .filter((d) => d.departmentId === w.departmentId && (!w.doctorId || d.id === w.doctorId))
      .map((d) => ({ d, slot: firstSlot(today, days, d, taken.get(d.id)!, minutes, soonest, tz) }))
      .filter((x): x is { d: Doctor; slot: Date } => !!x.slot)
      .sort((a, b) => a.slot.getTime() - b.slot.getTime());
    const best = found[0];
    if (!best) continue;
    taken.get(best.d.id)!.push({ startsAt: best.slot, minutes });
    const waited = Math.max(1, Math.round((now.getTime() - w.since.getTime()) / DAY));
    const when = `${dayName(best.slot, tz)}, ${clock(best.slot, tz)}`;
    drafts.push({
      agent: 'SCHEDULING',
      key: `book:${w.id}:${best.d.id}:${best.slot.toISOString()}`,
      title: `Book ${w.patient} with ${best.d.name}`,
      summary: `${when}. On the waitlist for ${plural(waited, 'day')}${w.urgent ? ', marked urgent' : ''}.`,
      decideBy: new Date(best.slot.getTime() - HOUR),
      action: { type: 'book', waitlistId: w.id, doctorId: best.d.id, startsAt: best.slot.toISOString() },
      body: {
        facts: [
          { label: 'Free time', value: when },
          { label: 'Visit', value: `${w.kind}, ${minutes} min` },
          { label: 'Waiting', value: plural(waited, 'day'), tone: waited > 7 ? 'warn' : 'plain' },
          { label: 'Department', value: w.department },
        ],
        reasons: [
          { title: `${best.d.name} has a free ${minutes} minutes`, text: 'Nobody else is booked at that time and it is inside clinic hours.', source: 'Schedule' },
          { title: w.urgent ? 'Marked urgent' : 'Longest wait that fits', text: w.urgent ? 'Urgent requests go before everyone else in line.' : 'People who have waited longest come first.', source: 'Waitlist', bars: line.filter((x) => x.departmentId === w.departmentId).slice(0, 5).map((x) => ({ label: x.patient, value: Math.max(1, Math.round((now.getTime() - x.since.getTime()) / DAY)), text: plural(Math.max(1, Math.round((now.getTime() - x.since.getTime()) / DAY)), 'day'), tone: x.id === w.id ? 'good' : 'plain' })) },
        ],
        steps: [
          { title: 'Books the visit', text: when },
          { title: 'Takes the person off the waitlist', text: w.patient },
          { title: 'Writes a message to the patient', text: 'It waits in the outbox until a message service is connected' },
        ],
        options: found.slice(1, 3).map((x) => ({ title: `${x.d.name}, ${dayName(x.slot, tz)}, ${clock(x.slot, tz)}`, text: 'Later than the time above' })),
      },
    });
  }
  return drafts;
}

/* Reminders */

export type Unconfirmed = { id: string; patient: string; startsAt: Date; department: string };

export function reminders(list: Unconfirmed[], limit: number, noShowRate: number, now: Date, tz: string): Draft[] {
  if (list.length === 0) return [];
  const picked = [...list].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, limit);
  const day = dayOf(picked[0].startsAt, tz);
  const per = new Map<string, number>();
  for (const a of picked) per.set(a.department, (per.get(a.department) ?? 0) + 1);
  return [{
    agent: 'REMINDERS',
    key: `remind:${day}`,
    title: `Remind ${plural(picked.length, 'patient')} about tomorrow`,
    summary: `They are booked for ${dayName(picked[0].startsAt, tz)} and have not confirmed.`,
    decideBy: new Date(picked[0].startsAt.getTime() - 12 * HOUR > now.getTime() ? picked[0].startsAt.getTime() - 12 * HOUR : picked[0].startsAt.getTime() - HOUR),
    action: { type: 'remind', appointmentIds: picked.map((a) => a.id) },
    body: {
      facts: [
        { label: 'Not confirmed', value: String(list.length) },
        { label: 'First visit', value: clock(picked[0].startsAt, tz) },
        { label: 'No-shows, last 30 days', value: `${noShowRate}%`, tone: noShowRate > 5 ? 'warn' : 'plain' },
      ],
      reasons: [{ title: 'Who has not answered', text: 'Visits for tomorrow that are booked but not confirmed.', source: 'Schedule', bars: [...per].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })) }],
      steps: [
        { title: 'Writes one message for each visit', text: `${plural(picked.length, 'message')} in the outbox` },
        { title: 'Marks the visits as reminded', text: 'Nobody gets a second reminder' },
      ],
      options: list.length > picked.length ? [{ title: `Remind all ${list.length}`, text: `Over your limit of ${limit}` }] : [],
      draft: 'Hello, this is a reminder of your visit tomorrow. Reply YES to confirm, or call us if you need another time.',
    },
  }];
}

/* Claims */

export type Denied = { id: string; number: number; patient: string; payer: string; service: string; amountCents: number; reason: string; serviceAt: Date; appealBy: Date };
/** How often appeals for a reason were paid before. */
export type PastAppeals = { reason: string; won: number; decided: number };

export function claims(list: Denied[], history: PastAppeals[], minDollars: number, now: Date, tz: string, max = 4): Draft[] {
  return list
    .filter((c) => c.amountCents >= minDollars * 100 && c.appealBy > now)
    .sort((a, b) => a.appealBy.getTime() - b.appealBy.getTime() || b.amountCents - a.amountCents)
    .slice(0, max)
    .map((c) => {
      const number = claimNo(c.number);
      const left = Math.max(1, Math.ceil((c.appealBy.getTime() - now.getTime()) / DAY));
      const past = history.find((h) => h.reason === c.reason);
      const text = appealDraft({ reason: c.reason, service: c.service, number, day: dayName(c.serviceAt, tz), amount: usd(c.amountCents) });
      return {
        agent: 'CLAIMS' as const,
        key: `appeal:${c.id}:${c.appealBy.toISOString().slice(0, 10)}`,
        title: `Appeal ${number}, ${usd(c.amountCents)}`,
        summary: `${c.payer} denied it: ${c.reason.toLowerCase()}. ${plural(left, 'day')} left to answer.`,
        decideBy: c.appealBy,
        action: { type: 'appeal' as const, claimId: c.id, text },
        body: {
          facts: [
            { label: 'Amount', value: usd(c.amountCents) },
            { label: 'Payer', value: c.payer },
            { label: 'Time left', value: plural(left, 'day'), tone: left <= 7 ? ('warn' as const) : ('plain' as const) },
            { label: 'Visit', value: `${c.service}, ${dayName(c.serviceAt, tz)}` },
          ],
          reasons: [
            { title: c.reason, text: 'The reason the payer gave. The text below answers it.', source: 'Claim' },
            past && past.decided > 0
              ? { title: `${past.won} of ${past.decided} past appeals like this were paid`, text: 'Appeals with the same denial reason.', source: 'Claims history', bars: [{ label: 'Paid', value: past.won, tone: 'good' as const }, { label: 'Denied again', value: past.decided - past.won }] }
              : { title: 'No past appeals like this', text: 'This is the first appeal with this denial reason.', source: 'Claims history' },
          ],
          steps: [
            { title: 'Saves the appeal with the claim', text: number },
            { title: 'Marks the claim as appealed', text: `Before ${dayName(c.appealBy, tz)}` },
          ],
          options: [{ title: 'Write it off', text: `Gives up ${usd(c.amountCents)}` }],
          draft: text,
        },
      };
    });
}

/* Billing */

export type Unbilled = { id: string; department: string; amountCents: number; serviceAt: Date };

export function billing(list: Unbilled[], days: number, now: Date, tz: string): Draft[] {
  const old = list.filter((c) => now.getTime() - c.serviceAt.getTime() >= days * DAY);
  if (old.length === 0) return [];
  const total = old.reduce((s, c) => s + c.amountCents, 0);
  const oldest = Math.round((now.getTime() - Math.min(...old.map((c) => c.serviceAt.getTime()))) / DAY);
  const per = new Map<string, number>();
  for (const c of old) per.set(c.department, (per.get(c.department) ?? 0) + c.amountCents);
  return [{
    agent: 'BILLING',
    key: `submit:${dayOf(now, tz)}`,
    title: `Submit ${plural(old.length, 'claim')} worth ${usd(total)}`,
    summary: `The visits ended at least ${plural(days, 'day')} ago and nobody has billed them.`,
    action: { type: 'submit', claimIds: old.map((c) => c.id) },
    body: {
      facts: [
        { label: 'Worth', value: usd(total) },
        { label: 'Claims', value: String(old.length) },
        { label: 'Oldest visit', value: `${plural(oldest, 'day')} ago`, tone: oldest > 14 ? 'warn' : 'plain' },
      ],
      reasons: [{ title: 'Money that is not on its way yet', text: 'Finished visits with a claim that is still a draft.', source: 'Claims', bars: [...per].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, text: usd(value) })) }],
      steps: [{ title: 'Marks the claims as submitted', text: plural(old.length, 'claim') }, { title: 'Starts the clock', text: 'They count as unpaid from today' }],
      options: [],
    },
  }];
}

/* Workforce */

export type Nurse = { id: string; name: string; unitId: string | null; hourlyCents: number; maxHours: number; shifts: { startsAt: Date; endsAt: Date }[] };
export type Ward = { id: string; name: string; patients: number; ratio: number };
export type Slot = { unitId: string; startsAt: Date; endsAt: Date; label: string; scheduled: number };

export const nursesNeeded = (patients: number, ratio: number) => Math.max(1, Math.ceil(patients / Math.max(1, ratio)));

const REST = 10 * HOUR;
/** Whether a nurse can take a shift: no overlap, ten hours of rest around it, and within the weekly hours. */
export function canWork(nurse: Pick<Nurse, 'shifts' | 'maxHours'>, shift: { startsAt: Date; endsAt: Date }, limit: number): 'ok' | 'rest' | 'hours' {
  const from = shift.startsAt.getTime() - REST;
  const to = shift.endsAt.getTime() + REST;
  if (nurse.shifts.some((s) => s.startsAt.getTime() < to && s.endsAt.getTime() > from)) return 'rest';
  // Every seven days that hold this shift count, also those that end with a later one.
  const all = [...nurse.shifts, shift];
  const ends = all.map((s) => s.endsAt).filter((end) => end >= shift.endsAt && end.getTime() < shift.startsAt.getTime() + 7 * DAY);
  return ends.some((end) => hoursInWeek(all, end) > Math.min(limit, nurse.maxHours)) ? 'hours' : 'ok';
}
/** Hours worked in the seven days before `end`. A shift that lies partly outside counts for the part inside. */
export function hoursInWeek(shifts: Nurse['shifts'], end: Date) {
  const from = end.getTime() - 7 * DAY;
  return Math.round(shifts.reduce((sum, s) => sum + Math.max(0, Math.min(s.endsAt.getTime(), end.getTime()) - Math.max(s.startsAt.getTime(), from)), 0) / HOUR);
}

export function workforce(slots: Slot[], wards: Ward[], nurses: Nurse[], limit: number, now: Date, tz: string, max = 3): Draft[] {
  const drafts: Draft[] = [];
  const used = new Set<string>();
  for (const slot of [...slots].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    if (drafts.length >= max) break;
    const ward = wards.find((w) => w.id === slot.unitId);
    if (!ward || slot.startsAt <= now) continue;
    const need = nursesNeeded(ward.patients, ward.ratio);
    if (slot.scheduled >= need) continue;
    const free = nurses
      .filter((n) => !used.has(n.id) && canWork(n, slot, limit) === 'ok')
      .map((n) => ({ n, hours: hoursInWeek(n.shifts, slot.endsAt), own: n.unitId === ward.id }))
      .sort((a, b) => Number(b.own) - Number(a.own) || a.hours - b.hours);
    const best = free[0];
    if (!best) continue;
    used.add(best.n.id);
    const length = (slot.endsAt.getTime() - slot.startsAt.getTime()) / HOUR;
    const cost = Math.round(best.n.hourlyCents * length);
    const when = `${dayName(slot.startsAt, tz)}, ${clock(slot.startsAt, tz)} to ${clock(slot.endsAt, tz)}`;
    drafts.push({
      agent: 'WORKFORCE',
      key: `shift:${ward.id}:${slot.startsAt.toISOString()}:${best.n.id}`,
      title: `Add ${best.n.name} to ${ward.name}`,
      summary: `${when}. ${plural(need - slot.scheduled, 'nurse')} short for ${plural(ward.patients, 'patient')}.`,
      costCents: cost,
      decideBy: new Date(Math.max(now.getTime() + 30 * MINUTE, slot.startsAt.getTime() - 4 * HOUR)),
      action: { type: 'shift', staffId: best.n.id, unitId: ward.id, startsAt: slot.startsAt.toISOString(), endsAt: slot.endsAt.toISOString() },
      body: {
        facts: [
          { label: 'Shift', value: when },
          { label: 'Nurses planned', value: `${slot.scheduled} of ${need}`, tone: 'warn' },
          { label: 'Patients on the ward', value: String(ward.patients) },
          { label: 'Cost', value: usd(cost) },
        ],
        reasons: [
          { title: `One nurse for ${ward.ratio} patients`, text: `That is the rule for ${ward.name}. With ${plural(ward.patients, 'patient')} it takes ${plural(need, 'nurse')}.`, source: 'Beds and shifts', bars: [{ label: 'Planned', value: slot.scheduled, tone: 'warn' }, { label: 'Needed', value: need }] },
          { title: `${best.n.name} has room this week`, text: `${best.own ? 'Works on this ward. ' : ''}At least ten hours of rest before and after.`, source: 'Shifts', bars: [{ label: 'Hours with this shift', value: best.hours + length, text: `${best.hours + length} h`, tone: 'good' }, { label: 'Limit', value: Math.min(limit, best.n.maxHours), text: `${Math.min(limit, best.n.maxHours)} h` }] },
        ],
        steps: [{ title: 'Adds the shift', text: when }, { title: 'Shows it on the staff page', text: best.n.name }],
        options: free.slice(1, 3).map((x) => ({ title: x.n.name, text: x.own ? `${x.hours + length} hours this week with the shift` : 'Works on another ward' })),
      },
    });
  }
  return drafts;
}

/* Beds */

export type WardBeds = { id: string; name: string; total: number; taken: number; free: number; cleaning: { id: string; label: string; since: Date; first: boolean }[] };

export function beds(wards: WardBeds[], limitPercent: number, now: Date): Draft[] {
  return wards
    .map((w) => ({ w, full: Math.round((w.taken / Math.max(1, w.total)) * 100) }))
    .filter(({ w, full }) => full >= limitPercent && w.cleaning.length > 0 && !w.cleaning.some((c) => c.first))
    .sort((a, b) => b.full - a.full)
    .slice(0, 2)
    .map(({ w, full }) => {
      const bed = [...w.cleaning].sort((a, b) => a.since.getTime() - b.since.getTime())[0];
      const waited = Math.max(1, Math.round((now.getTime() - bed.since.getTime()) / MINUTE));
      return {
        agent: 'BEDS' as const,
        key: `clean:${bed.id}:${bed.since.toISOString()}`,
        title: `Clean bed ${bed.label} first`,
        summary: `${w.name} is ${full}% full with ${plural(w.free, 'free bed')}.`,
        action: { type: 'clean' as const, bedId: bed.id },
        body: {
          facts: [
            { label: 'Ward', value: w.name },
            { label: 'Full', value: `${full}%`, tone: 'warn' as const },
            { label: 'Free beds', value: String(w.free) },
            { label: 'In cleaning', value: `${waited} min` },
          ],
          reasons: [{ title: `${w.name} is the fullest ward with a bed in cleaning`, text: 'The next patient for this ward would have to wait for a bed.', source: 'Beds', bars: wards.map((x) => ({ label: x.name, value: Math.round((x.taken / Math.max(1, x.total)) * 100), text: `${Math.round((x.taken / Math.max(1, x.total)) * 100)}%`, tone: x.id === w.id ? ('warn' as const) : ('plain' as const) })) }],
          steps: [{ title: 'Moves the bed to the top of the cleaning line', text: bed.label }],
          options: w.cleaning.filter((c) => c.id !== bed.id).slice(0, 2).map((c) => ({ title: `Bed ${c.label}`, text: 'Started later' })),
        },
      };
    });
}
