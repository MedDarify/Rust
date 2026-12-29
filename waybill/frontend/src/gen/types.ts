// Written by "go run ./cmd/types" from the Go contract. Do not edit.

export type Agent = {
  key: string;
  name: string;
  job: string;
  on: boolean;
  autonomy: number;
  today: number;
  waiting: number;
  accepted: number;
  minutes: number;
  lastAt: string | null;
  last: string;
};

export type AgentFile = {
  agent: Agent;
  capabilities: Capability[];
  waiting: Proposal[];
  recent: Proposal[];
  days: DayOfWork[];
};

export type Analytics = {
  days: number;
  onTime: Day[];
  loads: Day[];
  money: Day[];
  lanes: Lane[];
  lateWhy: Tally[];
  hours: Tally[];
  customers: Customer[];
  onTimeAll: number;
  onTimeBefore: number;
  revenue: number;
  revenueBefore: number;
  loadsAll: number;
  loadsBefore: number;
  costKm: number;
  costKmBefore: number;
  empty: number;
  emptyBefore: number;
  co2: number;
  co2Before: number;
};

export type AskDraft = {
  thread: string;
  shipment: string;
  tone: string;
  topic: string;
  driver: boolean;
};

export type AskPapers = {
  ids: string[];
};

export type Assign = {
  id: string;
  driverId: string;
};

export type Axles = {
  steer: number;
  drive: number;
  trailer: number;
  gross: number;
  steerMax: number;
  driveMax: number;
  trailerMax: number;
  grossMax: number;
};

export type Badges = {
  exceptions: number;
  inbox: number;
  agents: number;
  watching: number;
};

export type Block = {
  shipment: string;
  customer: string;
  color: string;
  from: string;
  to: string;
  start: string;
  end: string;
  state: string;
  risk: string;
};

export type Board = {
  from: string;
  to: string;
  crew: CrewRow[];
  queue: Shipment[];
};

export type Brief = {
  at: string;
  text: string;
  points: Fact[];
  asks: Proposal[];
  auto: Proposal[];
};

export type Candidate = {
  driverId: string;
  driver: string;
  vehicle: string;
  city: string;
  freeAt: string;
  awayKm: number;
  hoursLeft: number;
  onTime: number;
  score: number;
  fits: boolean;
  why: string[];
  but: string;
};

export type Candidates = {
  shipment: Shipment;
  candidates: Candidate[];
};

export type Capability = {
  key: string;
  agent: string;
  name: string;
  note: string;
  level: string;
  most: string;
  guard: number;
  unit: string;
  limit: string;
  week: number;
};

export type Check = {
  label: string;
  state: string;
  note: string;
};

export type ColumnMatch = {
  column: string;
  field: string;
  sure: number;
  example: string;
};

export type Company = {
  name: string;
  city: string;
  timezone: string;
};

export type Contact = {
  id: string;
  name: string;
  job: string;
  email: string;
  phone: string;
  main: boolean;
};

export type CrewRow = {
  driverId: string;
  driver: string;
  vehicle: string;
  home: string;
  cold: boolean;
  state: string;
  city: string;
  freeAt: string;
  hoursUsed: number;
  hoursLeft: number;
  blocks: Block[];
};

export type Customer = {
  id: string;
  name: string;
  industry: string;
  city: string;
  website: string;
  state: string;
  owner: string;
  since: string;
  terms: number;
  credit: number;
  ratePerKm: number;
  color: string;
  note: string;
  contact: string;
  active: number;
  delivered: number;
  before: number;
  onTime: number;
  onTimeBefore: number;
  revenue: number;
  revenueBefore: number;
  health: number;
  why: string;
};

export type CustomerFile = {
  customer: Customer;
  contacts: Contact[];
  sites: Site[];
  lanes: Lane[];
  onTime: Day[];
  active: Shipment[];
  late: Shipment[];
  papers: Paper[];
  brief: Fact[];
};

export type Customers = {
  customers: Customer[];
  total: number;
  tallies: Tally[];
};

export type Day = {
  day: string;
  value: number;
  other: number;
};

export type DayOfWork = {
  day: string;
  auto: number;
  approved: number;
  dismissed: number;
};

export type Decision = {
  id: string;
  yes: boolean;
  reason: string;
  text: string;
};

export type Detour = {
  found: boolean;
  via: string;
  km: number;
  extraKm: number;
  saves: number;
  eta: string | null;
  nowEta: string | null;
  inside: boolean;
  roads: string[];
  line: Point[];
  fuel: number;
  jamRef: string;
  jamFrom: string;
  jamTo: string;
  reason: string;
  leavesAt: string;
  joinsAt: string;
  decide: string | null;
};

export type Done = {
  message: string;
  id?: string;
};

export type Draft = {
  thread: string;
  to: string;
  driver: boolean;
  tone: string;
  text: string;
  why: string;
  template: string;
  auto: boolean;
};

export type Driver = {
  id: string;
  name: string;
  phone: string;
  email: string;
  home: string;
  state: string;
  vehicleId: string;
  vehicle: string;
  cold: boolean;
  hazard: boolean;
  since: string;
  licence: string;
  licenceUntil: string;
  medicalUntil: string;
  rating: number;
  trips: number;
  onTime: number;
  kmMonth: number;
  hoursToday: number;
  hoursWeek: number;
  shipment: string;
  near: string;
  note: string;
  warning: string;
};

export type DriverFile = {
  driver: Driver;
  vehicle: Vehicle | null;
  hours: Day[];
  checks: Check[];
  tip: string;
};

export type Drivers = {
  drivers: Driver[];
  total: number;
  tallies: Tally[];
};

export type Exception = {
  id: string;
  kind: string;
  title: string;
  summary: string;
  severity: string;
  state: string;
  shipment: string;
  customerId: string;
  customer: string;
  driverId: string;
  driver: string;
  vehicle: string;
  owner: string;
  impact: number;
  facts: Fact[];
  openedAt: string;
  openedBy: string;
  agent: boolean;
  dueAt: string;
  resolvedAt: string | null;
  outcome: string;
  cause: string;
};

export type ExceptionChange = {
  id: string;
  state: string;
  owner: string;
  note: string;
};

export type ExceptionFile = {
  exception: Exception;
  history: Happening[];
  draft: Draft;
  pattern: string;
  similar: Exception[];
};

export type Exceptions = {
  exceptions: Exception[];
  total: number;
  tallies: Tally[];
  open: number;
  critical: number;
  impact: number;
  avgMinutes: number;
  avgBefore: number;
  byAgents: number;
  resolved: number;
};

export type Fact = {
  label: string;
  value: string;
  tone?: string;
};

export type Fault = {
  code: number;
  message: string;
  field?: string;
};

export type FilledField = {
  field: string;
  label: string;
  value: string;
  sure: boolean;
};

export type Forecast = {
  part: string;
  worn: number;
  limit: number;
  days: number;
  km: number;
  cost: number;
  planned: boolean;
};

export type GiveVehicle = {
  id: string;
  driverId: string;
  reason: string;
};

export type Guardrail = {
  key: string;
  name: string;
  note: string;
  on: boolean;
  value: number;
  unit: string;
  fixed: boolean;
};

export type Happening = {
  at: string;
  kind: string;
  title: string;
  note: string;
  who: string;
  agent: boolean;
};

export type Health = {
  services: ServiceHealth[];
  traces: string;
  queues: string;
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

export type ID = {
  id: string;
};

export type Impact = {
  label: string;
  now: string;
  next: string;
  better: boolean;
};

export type Import = {
  text: string;
  fields: Record<string, string>;
  apply: boolean;
};

export type ImportPlan = {
  columns: ColumnMatch[];
  rows: ImportRow[];
  fresh: number;
  known: number;
  broken: number;
  applied: boolean;
  batch?: string;
};

export type ImportRow = {
  line: number;
  name: string;
  city: string;
  email: string;
  state: string;
  problem?: string;
};

export type Invite = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  link?: string;
};

export type Join = {
  token: string;
  name: string;
  password: string;
};

export type Lane = {
  from: string;
  to: string;
  count: number;
  onTime: number;
  rate: number;
};

export type Leg = {
  road: string;
  ref: string;
  from: string;
  to: string;
  km: number;
  at: string;
  passed: boolean;
  jam: boolean;
  slower: number;
};

export type Log = {
  entries: LogEntry[];
  total: number;
};

export type LogEntry = {
  id: string;
  at: string;
  who: string;
  agent: boolean;
  area: string;
  text: string;
  target: string;
};

export type Login = {
  email: string;
  password: string;
};

export type Loop = {
  id: string;
  name: string;
  day: string;
  driver: string;
  vehicle: string;
  leaves: string;
  stops: number;
  km: number;
  savesKm: number;
  late: number;
  depot: Place;
};

export type LoopFile = {
  loop: Loop;
  now: LoopPlan;
  better: LoopPlan;
  why: string[];
};

export type LoopOrder = {
  id: string;
  stops: string[];
  save: boolean;
};

export type LoopPlan = {
  km: number;
  minutes: number;
  fuel: number;
  inWindow: number;
  co2: number;
  backAt: string;
  stops: LoopStop[];
  line: Point[];
};

export type LoopStop = {
  id: string;
  customer: string;
  address: string;
  color: string;
  lat: number;
  lng: number;
  from: string;
  to: string;
  pallets: number;
  arrives: string;
  wait: number;
  late: number;
  was: number;
  done: boolean;
};

export type Loops = {
  loops: Loop[];
};

export type Me = {
  user: Person;
  company: Company;
  can: string[];
  sample: boolean;
};

export type Message = {
  id: string;
  at: string;
  out: boolean;
  who: string;
  text: string;
  agent: boolean;
  read: boolean;
};

export type Network = {
  places: Place[];
  roads: Road[];
  trucks: Truck[];
  sites: Site[];
};

export type NewCustomer = {
  id: string;
  name: string;
  industry: string;
  city: string;
  website: string;
  terms: number;
  credit: number;
  ratePerKm: number;
  contact: string;
  job: string;
  email: string;
  phone: string;
  address: string;
  opens: string;
  closes: string;
  note: string;
};

export type NewDriver = {
  id: string;
  name: string;
  phone: string;
  email: string;
  home: string;
  licence: string;
  licenceUntil: string;
  medicalUntil: string;
  cold: boolean;
  hazard: boolean;
  vehicleId: string;
  note: string;
};

export type NewException = {
  kind: string;
  severity: string;
  shipment: string;
  title: string;
  summary: string;
  also: string[];
};

export type NewInvite = {
  email: string;
  role: string;
};

export type NewJam = {
  road: string;
  speed: number;
  minutes: number;
  reason: string;
};

export type NewMessage = {
  thread: string;
  kind: string;
  customerId: string;
  driverId: string;
  name: string;
  company: string;
  shipment: string;
  subject: string;
  text: string;
  drafted: boolean;
  template: string;
};

export type NewNote = {
  id: string;
  kind: string;
  title: string;
  text: string;
};

export type NewPassword = {
  old: string;
  password: string;
};

export type NewService = {
  id: string;
  kind: string;
  workshop: string;
  day: string;
  time: string;
  note: string;
};

export type NewShipment = {
  customerId: string;
  po: string;
  fromSite: string;
  toSite: string;
  day: string;
  pickupFrom: string;
  pickupTo: string;
  dropDay: string;
  dropFrom: string;
  dropTo: string;
  pallets: number;
  kg: number;
  goods: string;
  cold: boolean;
  tempSet: number;
  rate: number;
  priority: string;
  instructions: string;
  paper: string;
};

export type NewState = {
  id: string;
  state: string;
  note: string;
};

export type NewVehicle = {
  vin: string;
  make: string;
  model: string;
  year: number;
  plate: string;
  cold: boolean;
  trailer: string;
  home: string;
  odometer: number;
  driverId: string;
};

export type News = {
  name: string;
  at: string;
  who: string;
  agent: boolean;
  id: string;
  text: string;
  tone?: string;
};

export type Overview = {
  paused: boolean;
  pausedBy: string;
  agents: Agent[];
  auto: number;
  asked: number;
  waiting: number;
  minutes: number;
  accepted: number;
  guardrails: Guardrail[];
  alone: string[];
  asks: string[];
};

export type Pallet = {
  slot: number;
  code: string;
  kg: number;
  priority: boolean;
};

export type Paper = {
  id: string;
  name: string;
  kind: string;
  state: string;
  shipment: string;
  customer: string;
  driver: string;
  at: string;
  bytes: number;
  note: string;
  holds: number;
};

export type Papers = {
  papers: Paper[];
  total: number;
  tallies: Tally[];
  holds: number;
};

export type People = {
  people: Person[];
  invites: Invite[];
};

export type Person = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  seenAt: string | null;
};

export type PersonChange = {
  id: string;
  role: string;
  active: boolean;
};

export type Place = {
  id: string;
  name: string;
  lat: number;
  lng: number;
};

export type Point = {
  lat: number;
  lng: number;
};

export type Proposal = {
  id: string;
  agent: string;
  capability: string;
  title: string;
  why: string;
  effect: string;
  impact: Impact[];
  shipment: string;
  driverId: string;
  exception: string;
  thread: string;
  vehicle: string;
  customer: string;
  text: string;
  held: string;
  state: string;
  urgent: boolean;
  minutes: number;
  money: number;
  score: number;
  createdAt: string;
  expiresAt: string | null;
  decidedAt: string | null;
  decidedBy: string;
  reason: string;
};

export type Proposals = {
  proposals: Proposal[];
  total: number;
  tallies: Tally[];
};

export type Pulse = {
  at: string;
  active: number;
  moving: number;
  loading: number;
  planned: number;
  open: number;
  late: number;
  risk: number;
  cold: number;
  deliveredToday: number;
  deliveredBefore: number;
  onTimeToday: number;
  onTimeWeek: number;
  onTimeBefore: number;
  causes: Tally[];
  hours: Day[];
};

export type Query = {
  q: string;
  state: string;
  customer: string;
  kind: string;
  owner: string;
  driver: string;
  days: number;
  page: number;
  size: number;
};

export type Quote = {
  km: number;
  minutes: number;
  suggested: number;
  low: number;
  high: number;
  loads: number;
  warning: string;
  betterFrom: string;
  betterTo: string;
  line: Point[];
  axles: Axles;
};

export type ReadResult = {
  fields: FilledField[];
  paper: string;
  problem: string;
};

export type Rebook = {
  id: string;
  from: string;
  to: string;
  reason: string;
};

export type Reroute = {
  id: string;
};

export type Resolve = {
  id: string;
  outcome: string;
  cause: string;
  note: string;
  tell: boolean;
};

export type Road = {
  id: string;
  ref: string;
  kind: string;
  from: string;
  to: string;
  km: number;
  speed: number;
  line: Point[];
  jam: boolean;
  reason?: string;
  until: string | null;
};

export type Rule = {
  id: string;
  name: string;
  when: string;
  over: number;
  unit: string;
  actions: string[];
  level: string;
  on: boolean;
  runs: number;
  lastAt: string | null;
};

export type Rules = {
  rules: Rule[];
};

export type Service = {
  id: string;
  vehicleId: string;
  kind: string;
  workshop: string;
  at: string;
  state: string;
  cost: number;
  odometer: number;
  note: string;
  by: string;
};

export type ServiceHealth = {
  name: string;
  up: boolean;
  ms: number;
};

export type SetLevel = {
  key: string;
  level: string;
  guard: number;
};

export type SetUp = {
  company: string;
  city: string;
  name: string;
  email: string;
  password: string;
};

export type Share = {
  id: string;
  hours: number;
  driver: boolean;
};

export type ShareLink = {
  token: string;
  shipment: string;
  path: string;
  driver: boolean;
  expiresAt: string;
};

export type Shipment = {
  id: string;
  customerId: string;
  customer: string;
  color: string;
  state: string;
  risk: string;
  priority: string;
  po: string;
  goods: string;
  pallets: number;
  kg: number;
  cold: boolean;
  tempSet: number;
  tempNow: number;
  pickup: Stop;
  drop: Stop;
  driverId: string;
  driver: string;
  vehicleId: string;
  trailer: string;
  km: number;
  kmDone: number;
  progress: number;
  lat: number;
  lng: number;
  heading: number;
  speed: number;
  road: string;
  near: string;
  resting: boolean;
  eta: string | null;
  lateMinutes: number;
  leavesAt: string;
  leftAt: string | null;
  doneAt: string | null;
  onTime: boolean;
  rerouted: string;
  rate: number;
  cost: number;
  instructions: string;
  lateWhy: string;
};

export type ShipmentFile = {
  shipment: Shipment;
  legs: Leg[];
  line: Point[];
  ahead: Point[];
  jams: Point[][];
  pallets: Pallet[];
  axles: Axles;
  history: Happening[];
  papers: Paper[];
  contacts: Contact[];
  links: ShareLink[];
};

export type Shipments = {
  shipments: Shipment[];
  total: number;
  tallies: Tally[];
};

export type Site = {
  id: string;
  customerId: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  opens: string;
  closes: string;
  note: string;
};

export type Slot = {
  from: string;
  to: string;
  fits: boolean;
};

export type Slots = {
  slots: Slot[];
};

export type StartState = {
  ready: boolean;
  sample: boolean;
};

export type Stop = {
  site: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  from: string;
  to: string;
};

export type Switch = {
  key: string;
  on: boolean;
};

export type Tally = {
  key: string;
  count: number;
};

export type Template = {
  id: string;
  name: string;
  topic: string;
  text: string;
  auto: boolean;
  uses: number;
};

export type Templates = {
  templates: Template[];
  fields: string[];
};

export type Thread = {
  id: string;
  subject: string;
  kind: string;
  name: string;
  company: string;
  customerId: string;
  driverId: string;
  shipment: string;
  color: string;
  unread: boolean;
  waiting: boolean;
  state: string;
  topic: string;
  last: string;
  lastAt: string;
};

export type ThreadChange = {
  id: string;
  state: string;
};

export type ThreadFile = {
  thread: Thread;
  messages: Message[];
  draft: Draft | null;
  replies: string[];
  summary: string[];
};

export type Threads = {
  threads: Thread[];
  total: number;
  unread: number;
  tallies: Tally[];
};

export type Token = {
  token: string;
};

export type Track = {
  shipment: string;
  customer: string;
  state: string;
  risk: string;
  pickup: Stop;
  drop: Stop;
  eta: string | null;
  doneAt: string | null;
  progress: number;
  lat: number;
  lng: number;
  heading: number;
  near: string;
  driver: string;
  goods: string;
  pallets: number;
  line: Point[];
  seenAt: string;
  timezone: string;
};

export type Trial = {
  key: string;
  level: string;
  guard: number;
  days: number;
};

export type TrialCase = {
  proposal: Proposal;
  would: string;
  person: string;
  agrees: boolean;
};

export type TrialResult = {
  days: number;
  cases: number;
  run: number;
  ask: number;
  agrees: number;
  against: number;
  minutes: number;
  differ: TrialCase[];
  advice: string;
};

export type Truck = {
  shipment: string;
  customer: string;
  driver: string;
  vehicle: string;
  from: string;
  to: string;
  lat: number;
  lng: number;
  heading: number;
  speed: number;
  state: string;
  progress: number;
  cold: boolean;
};

export type VIN = {
  vin: string;
  valid: boolean;
  make: string;
  country: string;
  year: number;
  problem: string;
  known: string;
};

export type Vehicle = {
  id: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  plate: string;
  state: string;
  color: string;
  cold: boolean;
  trailer: string;
  home: string;
  driverId: string;
  driver: string;
  odometer: number;
  engineHours: number;
  fuel: number;
  brakes: number;
  tyres: number;
  coolant: number;
  battery: number;
  nextService: number;
  health: number;
  kmMonth: number;
  shipment: string;
  near: string;
  since: string;
  warning: string;
};

export type VehicleFile = {
  vehicle: Vehicle;
  hours: Day[];
  forecast: Forecast[];
  services: Service[];
  checks: Check[];
};

export type VehicleState = {
  id: string;
  state: string;
};

export type Vehicles = {
  vehicles: Vehicle[];
  total: number;
  tallies: Tally[];
};
