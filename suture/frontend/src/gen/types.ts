// Written by scripts/types.mjs from the gRPC contracts. Don't change it by hand.
export type Ids = {
  ids: string[];
  note: string;
};
export type Moved = {
  count: number;
  cents: number;
};
export type Reason = {
  id: string;
  text: string;
};
export type Payer = {
  code: string;
  name: string;
  kind: string;
};
export type Claim = {
  id: string;
  claimNo: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  clinicId: string;
  staffName: string;
  payer: string;
  serviceCode: string;
  service: string;
  kind: string;
  serviceDay: string;
  cents: number;
  paidCents: number;
  status: string;
  denial: string;
  denialText: string;
  appealBy: string;
  authNo: string;
  hasNote: boolean;
  memberNo: string;
  sentOn: string;
  answeredOn: string;
  reworked: boolean;
  version: number;
};
export type Claims = {
  rows: Claim[];
  total: number;
  pages: number;
  cents: number;
  byStatus: Slice[];
};
export type ClaimEvent = {
  at: string;
  text: string;
  actor: string;
  tone: string;
};
export type ClaimFile = {
  claim: Claim | null;
  events: ClaimEvent[];
  similar: Slice[];
};
export type ClaimFix = {
  id: string;
  authNo: string;
  memberNo: string;
  version: number;
};
export type Cell = {
  clinicId: string;
  payer: string;
  allowed: number;
  paid: number;
  denied: number;
  waiting: number;
  draft: number;
  claims: number;
  denials: number;
};
export type Why = {
  clinicId: string;
  payer: string;
  denial: string;
  claims: number;
  cents: number;
  canAppeal: number;
  appealCents: number;
};
export type DenialFlow = {
  claims: number;
  denied: number;
  reworked: number;
  recovered: number;
  untouched: number;
  waiting: number;
  writtenOff: number;
  recoveredCents: number;
  days: number;
  oldestDays: number;
};
export type MoneyMonth = {
  cells: Cell[];
  why: Why[];
  flow: DenialFlow | null;
  allowedBefore: number;
  paidBefore: number;
  deniedBefore: number;
  claimsBefore: number;
  drafts: number;
  draftCents: number;
  openDenials: number;
  payers: Payer[];
};
export type RevenueMonth = {
  month: string;
  payer: string;
  paid: number;
  allowed: number;
};
export type Aging = {
  payer: string;
  fresh: number;
  month: number;
  older: number;
  days: number;
};
export type CohortCell = {
  month: string;
  after: number;
  share: number;
};
export type Revenue = {
  months: RevenueMonth[];
  aging: Aging[];
  cohort: CohortCell[];
  payers: Payer[];
};
export type Step = {
  label: string;
  cents: number;
  kind: string;
};
export type Comparison = {
  steps: Step[];
  denials: Slice[];
  now: number;
  before: number;
  cause: string;
  causeClaims: number;
  causeCents: number;
  causePayer: string;
  since: string;
  kinds: Slice[];
  nowLabel: string;
  beforeLabel: string;
  claimsLooked: number;
};
export type Appeals = {
  ready: Claim[];
  held: Claim[];
  readyCents: number;
  heldCents: number;
  chance: number;
  lookedAt: number;
};
export type Batch = {
  id: string;
  claims: number;
  cents: number;
  status: string;
  leavesAt: string;
  approvedBy: string;
  createdAt: string;
  title: string;
};
export type Batches = {
  rows: Batch[];
};
export type Deposit = {
  id: string;
  reference: string;
  payer: string;
  day: string;
  cents: number;
  expected: number;
  status: string;
  note: string;
  claims: number;
};
export type Deposits = {
  rows: Deposit[];
  cents: number;
  open: number;
  openCents: number;
};
export type DepositFile = {
  deposit: Deposit | null;
  claims: Claim[];
};
export type Invoice = {
  id: string;
  invoiceNo: string;
  patientId: string;
  patientName: string;
  clinicId: string;
  cents: number;
  paidCents: number;
  issuedOn: string;
  dueOn: string;
  status: string;
  about: string;
};
export type Invoices = {
  rows: Invoice[];
  total: number;
  pages: number;
  openCents: number;
  lateCents: number;
};
export type PaymentRequest = {
  id: string;
  cents: number;
  method: string;
  note: string;
};
export type PatientMoney = {
  claims: Claim[];
  invoices: Invoice[];
  openCents: number;
  payers: Payer[];
};
export type Patient = {
  id: string;
  recordNo: string;
  name: string;
  born: string;
  sex: string;
  phone: string;
  email: string;
  payer: string;
  memberNo: string;
  clinicId: string;
  since: string;
  lastVisit: string;
  state: string;
  allergies: number;
  unread: number;
  followUp: string;
};
export type Patients = {
  rows: Patient[];
  total: number;
  pages: number;
  waiting: Slice[];
  active: number;
  overdue: number;
};
export type Allergy = {
  id: string;
  patientId: string;
  name: string;
  reaction: string;
  year: string;
};
export type Problem = {
  id: string;
  patientId: string;
  name: string;
  since: string;
  state: string;
};
export type Medicine = {
  id: string;
  patientId: string;
  name: string;
  dose: string;
  how: string;
  runsOut: string;
  refills: number;
  state: string;
  patientName: string;
  sure: boolean;
};
export type Renewal = {
  id: string;
  days: number;
};
export type TestResult = {
  id: string;
  patientId: string;
  name: string;
  kind: string;
  value: number;
  unit: string;
  low: number;
  high: number;
  takenOn: string;
  reading: string;
  seenBy: string;
  flagged: boolean;
  patientName: string;
};
export type Message = {
  id: string;
  patientId: string;
  fromPatient: boolean;
  body: string;
  at: string;
  author: string;
  seen: boolean;
  patientName: string;
};
export type Visit = {
  id: string;
  patientId: string;
  patientName: string;
  staffId: string;
  staffName: string;
  clinicId: string;
  at: string;
  kind: string;
  reason: string;
  status: string;
  story: string;
  findings: string;
  assessment: string;
  plan: string;
  serviceCode: string;
  signedBy: string;
  signedAt: string;
  version: number;
};
export type PatientFile = {
  patient: Patient | null;
  allergies: Allergy[];
  problems: Problem[];
  medicines: Medicine[];
  results: TestResult[];
  messages: Message[];
  visits: Visit[];
  brief: Brief[];
};
export type Brief = {
  text: string;
  source: string;
  tone: string;
};
export type Mismatch = {
  medicineId: string;
  name: string;
  listed: string;
  written: string;
};
export type Settle = {
  visitId: string;
  medicineId: string;
  noteIsRight: boolean;
};
export type VisitFile = {
  visit: Visit | null;
  mismatches: Mismatch[];
  missing: string[];
  patient: Patient | null;
  allergies: Allergy[];
  medicines: Medicine[];
  results: TestResult[];
};
export type ClinicalWork = {
  open: Visit[];
  results: TestResult[];
  renewals: Medicine[];
  messages: Message[];
  notes: Slice[];
  signedWeek: number;
  oldestDays: number;
  openTotal: number;
};
export type PatientCounts = {
  active: number;
  total: number;
  overdue: number;
  fresh: number;
};
export type Empty = Record<string, never>;
export type Id = {
  id: string;
};
export type Find = {
  q: string;
  status: string;
  kind: string;
  clinicId: string;
  staffId: string;
  patientId: string;
  payer: string;
  from: string;
  to: string;
  page: number;
};
export type Event = {
  id: string;
  topic: string;
  body: string;
  actor: string;
  at: string;
};
export type Hit = {
  kind: string;
  id: string;
  title: string;
  note: string;
};
export type Hits = {
  hits: Hit[];
};
export type Slice = {
  key: string;
  label: string;
  value: number;
  other: number;
};
export type AppState = {
  ready: boolean;
  demo: boolean;
  organization: string;
};
export type SetUpRequest = {
  organization: string;
  timezone: string;
  name: string;
  email: string;
  password: string;
};
export type SignInRequest = {
  email: string;
  password: string;
  device: string;
};
export type Token = {
  token: string;
};
export type Session = {
  token: string;
  hours: number;
};
export type Organization = {
  name: string;
  timezone: string;
  phone: string;
};
export type Person = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  lastSeen: string;
};
export type Me = {
  user: Person | null;
  organization: Organization | null;
  can: Record<string, string>;
};
export type PasswordChange = {
  old: string;
  password: string;
  token: string;
};
export type InviteRequest = {
  email: string;
  role: string;
};
export type InviteLink = {
  token: string;
  email: string;
  expires: string;
};
export type InviteView = {
  id: string;
  email: string;
  role: string;
  expires: string;
  organization: string;
  invitedBy: string;
};
export type AcceptRequest = {
  token: string;
  name: string;
  password: string;
};
export type PersonChange = {
  id: string;
  role: string;
  active: boolean;
};
export type People = {
  people: Person[];
  invites: InviteView[];
};
export type LogLine = {
  id: string;
  at: string;
  actor: string;
  service: string;
  text: string;
  target: string;
};
export type Activity = {
  lines: LogLine[];
  pages: number;
};
export type Fact = {
  label: string;
  value: string;
  note: string;
  target: string;
};
export type Sure = {
  label: string;
  level: string;
  score: number;
};
export type Node = {
  id: string;
  label: string;
  value: string;
  parent: string;
  level: string;
};
export type Finding = {
  id: string;
  kind: string;
  title: string;
  summary: string;
  area: string;
  basis: string;
  clinicId: string;
  cents: number;
  impact: string;
  facts: Fact[];
  sure: Sure[];
  map: Node[];
  action: string;
  target: string;
  status: string;
  foundAt: string;
  decidedBy: string;
  decidedAt: string;
  note: string;
  chart: Slice[];
  chartTitle: string;
  unproven: string;
};
export type Findings = {
  open: Finding[];
  decided: Finding[];
  lookedAt: string;
  claims: number;
  bookings: number;
};
export type FindingDecision = {
  id: string;
  yes: boolean;
  note: string;
};
export type Rule = {
  kind: string;
  active: boolean;
  limit: number;
  unit: string;
  name: string;
  about: string;
  found: number;
};
export type Rules = {
  rules: Rule[];
};
export type Question = {
  text: string;
  after: string;
};
export type Chart = {
  kind: string;
  title: string;
  note: string;
  slices: Slice[];
  unit: string;
};
export type NextStep = {
  title: string;
  note: string;
  label: string;
  target: string;
};
export type Answer = {
  id: string;
  question: string;
  askedAt: string;
  headline: string;
  text: string;
  charts: Chart[];
  sure: Sure[];
  compared: Fact[];
  sources: Fact[];
  steps: NextStep[];
  ideas: string[];
  unproven: string;
  answerTo: string;
};
export type Asked = {
  id: string;
  question: string;
  askedAt: string;
};
export type Questions = {
  rows: Asked[];
  ideas: string[];
};
export type ReportRequest = {
  kind: string;
  month: string;
  clinicId: string;
};
export type ReportPart = {
  title: string;
  text: string;
  chart: Chart | null;
  facts: Fact[];
};
export type Report = {
  id: string;
  kind: string;
  title: string;
  month: string;
  clinicId: string;
  status: string;
  writtenAt: string;
  writtenBy: string;
  approvedBy: string;
  approvedAt: string;
  summary: string;
  parts: ReportPart[];
};
export type Reports = {
  rows: Report[];
};
export type Clinic = {
  id: string;
  name: string;
  address: string;
  phone: string;
  opens: number;
  closes: number;
  slug: string;
};
export type Clinics = {
  clinics: Clinic[];
};
export type ClosedDay = {
  id: string;
  clinicId: string;
  day: string;
  reason: string;
};
export type Room = {
  id: string;
  clinicId: string;
  name: string;
  kind: string;
  state: string;
  patientName: string;
  staffName: string;
  since: string;
  appointmentId: string;
};
export type ClinicFile = {
  clinic: Clinic | null;
  rooms: Room[];
  closed: ClosedDay[];
  queue: Appointment[];
  staff: StaffDay[];
  now: ClinicNumbers | null;
  before: ClinicNumbers | null;
  hours: Slice[];
};
export type ClinicNumbers = {
  clinicId: string;
  booked: number;
  seen: number;
  noShows: number;
  cancelled: number;
  leftEarly: number;
  wait: number;
  onTime: number;
  roomUse: number;
  providers: number;
};
export type Appointment = {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  staffId: string;
  staffName: string;
  clinicId: string;
  clinicName: string;
  startsAt: string;
  minutes: number;
  kind: string;
  reason: string;
  status: string;
  source: string;
  arrivedAt: string;
  roomedAt: string;
  finishedAt: string;
  room: string;
  note: string;
  version: number;
};
export type StaffDay = {
  id: string;
  name: string;
  title: string;
  clinicId: string;
  from: number;
  to: number;
  late: number;
  booked: number;
  done: number;
  off: boolean;
};
export type Calendar = {
  appointments: Appointment[];
  staff: StaffDay[];
  closed: ClosedDay[];
};
export type Day = {
  day: string;
  booked: number;
  capacity: number;
  closed: boolean;
  noShows: number;
};
export type Month = {
  days: Day[];
};
export type SlotRequest = {
  clinicId: string;
  staffId: string;
  from: string;
  minutes: number;
  appointmentId: string;
};
export type Slot = {
  staffId: string;
  staffName: string;
  startsAt: string;
};
export type Slots = {
  slots: Slot[];
  day: string;
  nextDay: string;
};
export type BookRequest = {
  patientId: string;
  patientName: string;
  patientPhone: string;
  staffId: string;
  clinicId: string;
  startsAt: string;
  minutes: number;
  kind: string;
  reason: string;
  source: string;
  waitingId: string;
};
export type MoveRequest = {
  id: string;
  staffId: string;
  startsAt: string;
  version: number;
};
export type StatusChange = {
  id: string;
  status: string;
  reason: string;
};
export type WaitingRow = {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  clinicId: string;
  kind: string;
  wants: string;
  since: string;
  minutes: number;
};
export type Waiting = {
  rows: WaitingRow[];
};
export type StaffMember = {
  id: string;
  name: string;
  role: string;
  title: string;
  clinicId: string;
  email: string;
  phone: string;
  licenceNo: string;
  licenceUntil: string;
  startsOn: string;
  active: boolean;
  visits: number;
  onTime: number;
  hours: number;
};
export type StaffList = {
  rows: StaffMember[];
  licencesSoon: number;
  offToday: number;
  openShifts: number;
};
export type StaffFile = {
  member: StaffMember | null;
  shifts: Shift[];
  timeOff: TimeOff[];
  visits: Slice[];
  kinds: Slice[];
  wait: number;
  noShow: number;
};
export type Shift = {
  id: string;
  staffId: string;
  staffName: string;
  clinicId: string;
  day: string;
  from: number;
  to: number;
  role: string;
  published: boolean;
  clash: string;
};
export type Week = {
  shifts: Shift[];
  staff: StaffMember[];
  off: TimeOff[];
  changes: number;
  closed: ClosedDay[];
};
export type Published = {
  count: number;
};
export type TimeOff = {
  id: string;
  staffId: string;
  staffName: string;
  from: string;
  to: string;
  reason: string;
  status: string;
  decidedBy: string;
  clinicId: string;
  booked: number;
  title: string;
};
export type TimeOffList = {
  rows: TimeOff[];
};
export type Decision = {
  id: string;
  yes: boolean;
};
export type Flow = {
  booked: number;
  sources: Slice[];
  arrived: number;
  noShow: number;
  cancelled: number;
  seen: number;
  leftEarly: number;
  kinds: Slice[];
  followUp: number;
  daysAhead: number;
  wait: number;
  minutes: number;
  bookedAgain: number;
};
export type HeatCell = {
  weekday: number;
  hour: number;
  wait: number;
  visits: number;
};
export type Pulse = {
  clinics: ClinicNumbers[];
  before: ClinicNumbers[];
  heat: HeatCell[];
  noShowDays: Slice[];
  trend: Slice[];
  bookedToday: number;
  seenToday: number;
  waitToday: number;
  late: StaffDay[];
};
export type LoadDay = {
  day: string;
  clinicId: string;
  booked: number;
  capacity: number;
  usual: number;
  low: number;
  high: number;
};
export type Load = {
  days: LoadDay[];
};
export type FillRequest = {
  clinicId: string;
  day: string;
  apply: boolean;
  waitingIds: string[];
};
export type FillPlan = {
  steps: FillStep[];
  openSlots: number;
  booked: number;
};
export type FillStep = {
  who: WaitingRow | null;
  slot: Slot | null;
};
