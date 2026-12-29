/**
 * What the API answers with. The web app uses a copy of this file (npm run types), and a test compares the two.
 * A moment is an ISO 8601 string in UTC.
 */
export type Role = "ADMIN" | "MEMBER";
export type Tone = "BALANCED" | "WARM" | "DIRECT";
export type Length = "SHORT" | "MEDIUM" | "LONG";
export type Accent = "INK" | "FERN" | "IRIS" | "EMBER";
export type SkyChoice = "CLOCK" | "DAWN" | "DAY" | "DUSK" | "NIGHT";
export type PlanId = "FREE" | "PLUS" | "TEAM";

export type Prefs = {
  tone: Tone;
  length: Length;
  instructions: string;
  showSteps: boolean;
  useMemory: boolean;
  model: string;
  accent: Accent;
  sky: SkyChoice;
  uses: string[];
  welcomed: boolean;
};
export type Person = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
};
export type Limits = {
  credits: number;
  storageMb: number;
  agents: number;
  people: number;
};
export type PlanView = {
  id: PlanId;
  name: string;
  about: string;
  limits: Limits;
  points: string[];
};
export type Start = {
  ready: boolean;
  workspace: string | null;
  sample: boolean;
};
export type Me = {
  user: Person;
  prefs: Prefs;
  workspace: {
    name: string;
    timezone: string;
    sample: boolean;
    plan: PlanId;
    offset: number;
  };
  credits: { used: number; limit: number; resetsAt: string };
  waiting: number;
};
export type InviteView = {
  id: string;
  email: string;
  role: Role;
  invitedBy: string;
  expiresAt: string;
};
export type People = { people: Person[]; invites: InviteView[] };
export type DeviceView = {
  id: string;
  current: boolean;
  lastUsed: string;
  device: string;
};

export type ModelView = {
  id: string;
  name: string;
  about: string;
  ready: boolean;
  price: string;
};
export type Models = { models: ModelView[]; key: boolean };

/** One thing the engine did on the way to an answer. */
export type Step = { name: string; detail?: string };
export type ChartRow = {
  key: string;
  value: number;
  other?: number;
  gap?: number;
};
export type ChartBlock = {
  type: "chart";
  form: "bar" | "line";
  title: string;
  note?: string;
  unit: Unit;
  names: [string, string?];
  rows: ChartRow[];
};
export type TableBlock = {
  type: "table";
  title: string;
  head: string[];
  rows: string[][];
  numeric: boolean[];
};
export type DraftBlock = { type: "draft"; title: string; blocks: DocBlock[] };
export type PictureBlock = {
  type: "pictures";
  prompt: string;
  recipes: Recipe[];
};
export type Block = ChartBlock | TableBlock | DraftBlock | PictureBlock;
export type Unit = "money" | "number" | "percent";
export type Source = { fileId: string; name: string; quote?: string };
export type Parts = {
  steps: Step[];
  blocks: Block[];
  sources: Source[];
  next: string[];
};

export type FileRef = { id: string; name: string; note: string };
export type MessageView = {
  id: string;
  role: "user" | "assistant";
  text: string;
  parts: Parts;
  files: FileRef[];
  model: string;
  tokens: number;
  credits: number;
  ms: number;
  feedback: number;
  state: "DONE" | "STOPPED" | "FAILED";
  at: string;
};
export type ChatLine = {
  id: string;
  title: string;
  pinned: boolean;
  shared: boolean;
  project: { id: string; name: string } | null;
  last: string;
  updatedAt: string;
};
export type ChatView = ChatLine & {
  model: string;
  mine: boolean;
  owner: string;
  shareToken: string | null;
  messages: MessageView[];
};
export type SharedChat = {
  title: string;
  owner: string;
  workspace: string;
  updatedAt: string;
  messages: MessageView[];
};
/** The lines of an answer while it is being written. */
export type Piece =
  | { type: "start"; chatId: string; question: MessageView }
  | { type: "step"; step: Step }
  | { type: "text"; text: string }
  | { type: "block"; block: Block }
  | { type: "end"; message: MessageView }
  | { type: "problem"; message: string };

export type FileKind = "SHEET" | "DOC" | "CODE" | "IMAGE" | "OTHER";
export type FileView = {
  id: string;
  name: string;
  kind: FileKind;
  mime: string;
  size: number;
  note: string;
  starred: boolean;
  readable: boolean;
  recipe: Recipe | null;
  project: { id: string; name: string } | null;
  owner: string;
  updatedAt: string;
  createdAt: string;
};
export type FileList = {
  files: FileView[];
  total: number;
  page: number;
  pages: number;
  used: number;
  limit: number;
  counts: Record<FileKind, number>;
};
export type Column = {
  name: string;
  type: "number" | "date" | "text";
  unit: Unit;
  filled: number;
};
export type SheetView = {
  columns: Column[];
  rows: string[][];
  total: number;
  page: number;
  pages: number;
};
export type FileDetail = FileView & {
  text: string | null;
  usedIn: { id: string; title: string }[];
};

export type PictureForm =
  | "BLOOM"
  | "DUNES"
  | "ORB"
  | "RIBBON"
  | "FACETS"
  | "HORIZON";
/** Everything needed to draw a picture again, in any size. The browser draws it with a shader. */
export type Recipe = {
  seed: number;
  form: PictureForm;
  colors: string[];
  light: number;
  soft: number;
  grain: number;
  count: number;
  ratio: "1:1" | "4:3" | "16:9" | "3:4";
  prompt: string;
};

export type DocBlockType =
  | "title"
  | "heading"
  | "text"
  | "bullet"
  | "todo"
  | "note";
export type DocBlock = {
  id: string;
  type: DocBlockType;
  text: string;
  done?: boolean;
};
export type DocLine = {
  id: string;
  title: string;
  about: string;
  project: { id: string; name: string } | null;
  owner: string;
  updatedAt: string;
  todo: { done: number; all: number };
};
export type DocView = DocLine & {
  blocks: DocBlock[];
  version: number;
  chatId: string | null;
};
export type VersionView = {
  version: number;
  title: string;
  by: string;
  note: string;
  at: string;
};
export type Suggestion = {
  note: string;
  changes: { id: string; before: string; after: string }[];
  added: DocBlock[];
};

export type ProjectLine = {
  id: string;
  name: string;
  about: string;
  hue: number;
  chats: number;
  files: number;
  docs: number;
  updatedAt: string;
};
export type ProjectView = ProjectLine & {
  instructions: string;
  chatList: ChatLine[];
  fileList: FileView[];
  docList: DocLine[];
};

export type AgentKind =
  | "INBOX"
  | "REPORT"
  | "WATCH"
  | "TIDY"
  | "DIGEST"
  | "ASK";
export type Every = "MANUAL" | "HOUR" | "DAY" | "WEEK";
export type Schedule = { every: Every; at: string; weekday: number };
export type AgentTemplate = {
  kind: AgentKind;
  name: string;
  about: string;
  steps: string[];
  asks: string;
  tools: string[];
  needsFile: boolean;
  needsModel: boolean;
  schedule: Schedule;
};
export type RunState = "RUNNING" | "WAITING" | "DONE" | "FAILED" | "STOPPED";
export type RunItem = {
  title: string;
  note?: string;
  state?: "WAITING" | "DONE" | "SKIPPED";
};
export type RunStep = {
  name: string;
  tool: string;
  state: "DONE" | "RUNNING" | "WAITING" | "FAILED" | "LATER";
  ms: number;
  tags?: string[];
  items?: RunItem[];
};
export type AgentView = {
  id: string;
  kind: AgentKind;
  name: string;
  about: string;
  instructions: string;
  tools: string[];
  schedule: Schedule;
  askFirst: boolean;
  active: boolean;
  nextRunAt: string | null;
  owner: string;
  file: { id: string; name: string } | null;
  threshold: number | null;
  last: RunLine | null;
  runs: number;
  done: number;
  minutes: number;
  days: number[];
};
export type RunLine = {
  id: number;
  agentId: string;
  agent: string;
  kind: AgentKind;
  state: RunState;
  trigger: "MANUAL" | "SCHEDULE";
  by: string;
  summary: string;
  step: number;
  steps: number;
  waiting: number;
  startedAt: string;
  endedAt: string | null;
  ms: number;
  credits: number;
};
export type ApprovalView = {
  id: string;
  runId: number;
  agentId: string;
  agent: string;
  kind: "SEND_MAIL" | "DELETE_FILE" | "RENAME_FILE";
  title: string;
  why: string;
  to?: string;
  subject?: string;
  body?: string;
  from?: string;
  at: string;
  state: "WAITING" | "APPROVED" | "SKIPPED";
  decidedBy: string | null;
  decidedAt: string | null;
};
export type RunView = RunLine & {
  list: RunStep[];
  approvals: ApprovalView[];
  doc: { id: string; title: string } | null;
};
export type AgentsView = {
  agents: AgentView[];
  numbers: { runs: number; success: number; ms: number; waiting: number };
  limit: number;
};

export type MailLabel = "REPLY" | "FYI" | "NEWS";
export type MailView = {
  id: string;
  box: "IN" | "SENT";
  name: string;
  address: string;
  subject: string;
  body: string;
  label: MailLabel | null;
  urgent: boolean;
  read: boolean;
  at: string;
  by: string | null;
};

export type MemoryView = { id: string; text: string; at: string };
export type NoticeView = {
  id: string;
  kind: "ASK" | "DONE" | "FAILED" | "PEOPLE" | "CREDITS";
  title: string;
  detail: string;
  href: string;
  at: string;
  fresh: boolean;
};
export type Hit = {
  kind: "chat" | "file" | "doc" | "agent" | "project" | "mail";
  id: string;
  title: string;
  note: string;
  href: string;
  at: string;
};

export type UsageKind = "CHAT" | "AGENT" | "DOC" | "IMAGE" | "VOICE";
export type UsageDay = { day: string } & Record<UsageKind, number>;
export type UsageRow = { name: string; credits: number; count: number };
export type UsageView = {
  days: UsageDay[];
  total: number;
  before: number;
  counts: Record<UsageKind, { now: number; before: number }>;
  models: UsageRow[];
  people: UsageRow[];
  top: {
    name: string;
    href: string;
    kind: UsageKind;
    credits: number;
    count: number;
  }[];
  month: { used: number; limit: number; resetsAt: string; guess: number };
  storage: { used: number; limit: number };
  agents: { used: number; limit: number };
};
export type AuditView = {
  id: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
};
export type AuditPage = { entries: AuditView[]; page: number; pages: number };
