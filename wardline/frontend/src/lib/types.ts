/** What the back end sends. Dates are ISO texts, money is in cents. */
export type Role = "ADMIN" | "OPS" | "PHYSICIAN" | "NURSE" | "FRONT_DESK" | "BILLING" | "EXECUTIVE";
export type Area = "patients" | "contacts" | "clinical" | "schedule" | "flow" | "claims" | "reports" | "staff" | "agents" | "admin";
export type Level = "none" | "view" | "edit";
export type VisitStatus = "BOOKED" | "CONFIRMED" | "CHECKED_IN" | "IN_VISIT" | "DIAGNOSTICS" | "CHECKOUT" | "DONE" | "CANCELLED" | "NO_SHOW";
export type BedStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING" | "MAINTENANCE";
export type DischargeStep = "NOT_PLANNED" | "FORMS_PENDING" | "RIDE_PENDING" | "READY";
export type LabStatus = "ORDERED" | "COLLECTED" | "IN_LAB" | "RESULTED" | "SIGNED";
export type Flag = "low" | "normal" | "high" | null;
export type ClaimStatus = "DRAFT" | "SUBMITTED" | "DENIED" | "APPEALED" | "PAID";
export type AgentKind = "SCHEDULING" | "REMINDERS" | "CLAIMS" | "BILLING" | "WORKFORCE" | "BEDS";
export type SuggestionStatus = "WAITING" | "APPROVED" | "DISMISSED" | "EXPIRED";
export type StaffKind = "DOCTOR" | "NURSE" | "TECHNICIAN" | "FRONT_DESK";
export type Sex = "FEMALE" | "MALE" | "OTHER";
export type Priority = "ROUTINE" | "URGENT";
export type Paged = { total: number; page: number; pages: number };

export type Me = { user: { id: string; name: string; email: string; role: Role }; network: { name: string; timezone: string; demo: boolean; offset: number }; can: Record<Area, Level> };
export type Place = { id: string; name: string; short: string; kind: "HOSPITAL" | "CLINIC" };
export type DoctorItem = { id: string; name: string; departmentId: string; locationId: string; workDays: number[]; startMinute: number; endMinute: number };
export type Lists = {
  locations: Place[];
  departments: { id: string; name: string }[];
  units: { id: string; name: string; code: string; locationId: string; departmentId: string; nurseRatio: number; beds: number }[];
  doctors: DoctorItem[];
  visitKinds: { name: string; minutes: number; cents: number }[];
  labTests: { name: string; unit: string; low: number; high: number; sample: string; hours: number }[];
  payers: string[];
  denialReasons: string[];
};
export type Roles = { areas: Area[]; roles: Role[]; matrix: Record<Role, Record<Area, Level>> };
export type Users = { people: { id: string; name: string; email: string; role: Role; active: boolean; lastSeen: string | null }[]; invites: { id: string; email: string; role: Role; invitedBy: string; expiresAt: string }[] };
export type LogLine = { id: string; at: string; actor: string; agent: AgentKind | null; area: Area; action: string; detail: string; target: string | null };

export type PatientRow = { id: string; mrn: string; name: string; age: number; sex: Sex; payer: string; doctor: string | null; bed: string | null; todayStatus: VisitStatus | null; todayAt: string | null; nextAt: string | null; nextKind: string | null; lastAt: string | null };
export type PatientShow = "all" | "today" | "inside" | "admitted";
export type Contact = { birthDate: string; phone: string; email: string; address: string; memberId: string };
export type Vital = { id: string; takenAt: string; systolic: number; diastolic: number; pulse: number; oxygen: number; tempTenth: number; weightTenth: number; takenBy: string };
export type Medication = { id: string; name: string; dose: string; schedule: string; startedAt: string; stoppedAt: string | null; addedBy: string };
export type Note = { id: string; author: string; body: string; createdAt: string };
export type PatientVisit = { id: string; kind: string; status: VisitStatus; startsAt: string; minutes: number; room: string; reason: string; doctorId: string; doctor: string; department: string; location: string; checkedInAt: string | null; visitAt: string | null; diagnosticsAt: string | null; checkoutAt: string | null; doneAt: string | null };
export type PatientLab = { id: string; test: string; status: LabStatus; value: number | null; unit: string; low: number; high: number; flag: Flag; orderedAt: string };
export type PatientPage = {
  patient: { id: string; mrn: string; name: string; age: number; sex: Sex; language: string; payer: string; allergies: string[] | null; doctor: { id: string; name: string } | null; contact: Contact };
  visits: PatientVisit[];
  admission: { id: string; bed: string; unit: string; reason: string; admittedAt: string; expectedOutAt: string; step: DischargeStep } | null;
  team: { id: string; name: string; title: string; visits: number }[];
  messages: { id: string; body: string; createdAt: string }[];
  claims: { id: string; number: string; service: string; amountCents: number; paidCents: number; status: ClaimStatus; serviceAt: string }[] | null;
  clinical: { vitals: Vital[]; medications: Medication[]; notes: Note[]; labs: PatientLab[] } | null;
};
export type PatientInput = { name: string; birthDate: string; sex: Sex; phone: string; email: string; address: string; language: string; payer: string; memberId: string; allergies: string[]; doctorId: string | null };

export type Visit = { id: string; day: string; startMinute: number; startsAt: string; minutes: number; kind: string; room: string; status: VisitStatus; next: VisitStatus[]; reason: string; patientId: string; patient: string; mrn: string; doctorId: string; doctor: string; department: string; location: string; checkedInAt: string | null; visitAt: string | null; diagnosticsAt: string | null; checkoutAt: string | null; doneAt: string | null; reminderSentAt: string | null };
export type VisitQuery = { from: string; to: string; doctorId?: string; locationId?: string; departmentId?: string };
export type Slots = { works: boolean; minutes: number; slots: string[] };
export type Waiting = { id: string; patientId: string; patient: string; mrn: string; departmentId: string; department: string; doctorId: string | null; doctor: string | null; kind: string; priority: Priority; createdAt: string };

export type Stay = { id: string; patientId: string; patient: string; mrn: string; reason: string; admittedAt: string; expectedOutAt: string; step: DischargeStep };
export type Bed = { id: string; label: string; status: BedStatus; readyAt: string | null; cleanFirst: boolean; changedAt: string; stay: Stay | null };
export type Ward = { id: string; name: string; code: string; department: string; locationId: string; location: string; beds: Bed[] };

export type LabShow = "open" | "sign" | "all";
export type LabOrder = { id: string; number: string; patientId: string; patient: string; mrn: string; test: string; sample: string; unit: string; low: number; high: number; priority: Priority; status: LabStatus; value: number | null; flag: Flag; orderedBy: string; orderedAt: string; collectedAt: string | null; inLabAt: string | null; resultedAt: string | null; signedAt: string | null; signedBy: string | null; comment: string };
export type Labs = Paged & { orders: LabOrder[]; counts: { open: number; sign: number; all: number; urgent: number; hours: number | null } };

export type ClaimShow = "action" | "draft" | "open" | "denied" | "paid" | "all";
export type Claim = { id: string; number: string; patientId: string; patient: string; mrn: string; payer: string; service: string; code: string; amountCents: number; paidCents: number; status: ClaimStatus; denialReason: string | null; appealBy: string | null; serviceAt: string; submittedAt: string | null };
export type ClaimSummary = { collected: { cents: number; change: number | null }; open: { count: number; cents: number }; drafts: { count: number; cents: number }; denialRate: number; daysToPay: number | null; aging: { label: string; count: number; cents: number }[]; counts: Record<ClaimShow, number> };
export type ClaimPage = { claim: Claim & { appealText: string | null; decidedAt: string | null; doctor: string | null; department: string | null }; payments: { id: string; amountCents: number; method: string; paidAt: string }[]; log: LogLine[]; draft: string | null };

export type StaffPerson = { id: string; name: string; kind: StaffKind; title: string; departmentId: string; department: string; locationId: string; location: string; unitId: string | null; unit: string | null; workDays: number[]; startMinute: number; endMinute: number; maxHours: number; state: string; weekHours: number | null; visitsToday: number | null; nextShift: string | null };
export type StaffInput = Pick<StaffPerson, "name" | "kind" | "title" | "departmentId" | "locationId" | "unitId" | "workDays" | "startMinute" | "endMinute" | "maxHours">;
export type ShiftName = "DAY" | "NIGHT";
export type ShiftSlot = { day: string; name: ShiftName; startsAt: string; endsAt: string; nurses: { shiftId: string; id: string; name: string }[] };
export type ShiftWeek = { days: string[]; wards: { id: string; name: string; patients: number; ratio: number; need: number; slots: ShiftSlot[] }[] };
export type FreeNurse = { id: string; name: string; own: boolean; hours: number };

export type Agent = { kind: AgentKind; on: boolean; limit: number; lastRunAt: string | null; name: string; about: string; rule: { label: string; unit: string; min: number; max: number; start: number }; area: Area; waiting: number; approved: number; dismissed: number };
export type Suggestion = { id: string; agent: AgentKind; title: string; summary: string; status: SuggestionStatus; costCents: number | null; decideBy: string | null; decidedBy: string | null; decidedAt: string | null; reason: string | null; createdAt: string; mine: boolean };
export type BarTone = "good" | "warn" | "plain";
export type SuggestionBody = {
  draft?: string;
  facts: { label: string; value: string; tone?: BarTone }[];
  steps: { title: string; text: string }[];
  options: { title: string; text: string }[];
  reasons: { title: string; text: string; source: string; bars?: { label: string; value: number; text?: string; tone?: BarTone }[] }[];
};
export type SuggestionPage = Suggestion & { body: SuggestionBody; past: { all: number; approved: number; dismissed: number } };

export type FlowCounts = { booked: number; cancelled: number; missed: number; checkedIn: number; seen: number; diagnostics: number; done: number; waitMin: number | null; visitMin: number | null; diagnosticsMin: number | null; checkoutMin: number | null };
export type Overview = {
  at: string;
  money: { today: number; change: number | null; open: { count: number; cents: number } } | null;
  doctors: { today: number; busy: number; free: number };
  noShow: { rate: number; before: number | null };
  beds: { total: number; taken: number; free: number; cleaning: number; wards: { id: string; name: string; total: number; taken: number }[] } | null;
  visits: { booked: number; done: number; waiting: number; inside: number; coming: number; cancelled: number; missed: number };
  flow: FlowCounts;
  waits: { average: number | null; hours: { hour: number; min: number }[] };
  suggestion: { id: string; agent: AgentKind; title: string; summary: string; decideBy: string | null; mine: boolean } | null;
  after: { id: string; agent: AgentKind; title: string }[];
  suggestions: number;
};
export type Brief = { at: string; headline: string; lines: { title: string; text: string; tone: "good" | "warn" | "plain"; href: string }[]; waiting: { id: string; agent: AgentKind; title: string; summary: string; decideBy: string | null; by: string | null }[]; total: number };
export type Reports = {
  days: number;
  collected: { day: string; cents: number }[];
  visits: { day: string; done: number; missed: number; cancelled: number }[];
  departments: { name: string; visits: number; missed: number | null; cents: number; wait: number | null }[];
  payers: { name: string; cents: number }[];
  denials: { name: string; n: number; cents: number }[];
  doctors: { id: string; name: string; department: string; visits: number; used: number }[];
  weekdays: { dow: number; min: number }[];
};
export type Hit = { id: string; title: string; sub: string };
export type Hits = { patients: Hit[]; staff: Hit[]; claims: Hit[] };
export type Bell = { items: { id: string; kind: string; agent: AgentKind | null; title: string; text: string; href: string; at: string; new: boolean }[]; new: number };
export type Answer = { text: string; rows: { label: string; value: string; href?: string }[]; sources: string[]; link?: { href: string; label: string } };
export type Invite = { email: string; role: Role; network: string; invitedBy: string };
