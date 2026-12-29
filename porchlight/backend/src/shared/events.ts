/** The messages the four services send each other. They share this file and nothing else. */

/** Two installations can share one Kafka if each has a prefix of its own. The tests use this. */
export const PREFIX = process.env.KAFKA_PREFIX ?? '';
export const TOPICS = {
  /** Somebody wrote or said something. Key: the conversation, so its lines stay in order. */
  messages: `${PREFIX}inbox.messages`,
  /** What a helper wants to answer, and what it understood. Key: the conversation. */
  replies: `${PREFIX}helper.replies`,
  /** Facts about the shop: a talk ended, a visit was booked. Key: the person. */
  desk: `${PREFIX}desk.events`,
  /** What the helpers may know and do. Compacted: Kafka keeps only the newest message of every key. */
  knowledge: `${PREFIX}team.knowledge`,
  /** Texts and emails that should go out. Key: the person. */
  orders: `${PREFIX}courier.orders`,
  /** What became of them. Key: the person. */
  reports: `${PREFIX}courier.reports`,
  /** Messages nobody could handle, also after a few tries. */
  dead: `${PREFIX}dead.letters`,
};

/** Every message has the same envelope. The id lets a service notice that it has seen it before. */
export interface Envelope<Type extends string = string, Data = unknown> {
  id: string;
  type: Type;
  at: string;
  data: Data;
}

export const HELPERS = ['phone', 'chat', 'email', 'finder', 'visitors', 'reminders'] as const;
export type HelperId = (typeof HELPERS)[number];
export const CHANNELS = ['PHONE', 'CHAT', 'EMAIL', 'TEXT'] as const;
export type Channel = (typeof CHANNELS)[number];
export type Who = 'PERSON' | 'HELPER' | 'OWNER';
export type Slot = { start: string; label: string };
export type Fact = { label: string; value: string };

/** What a helper wants to remember until the next line of the same talk. It travels with the messages, so a helper keeps nothing itself. */
export type Memory = { offered?: Slot[]; asked?: 'name' | 'contact' | 'details'; want?: string; handed?: boolean; booked?: string; misses?: number; facts?: Fact[] };

export type Heard = Envelope<'heard', {
  conversationId: string;
  messageId: string;
  channel: Channel;
  text: string;
  subject?: string;
  history: { who: Who; text: string }[];
  memory: Memory;
  person: { name: string | null; phone: string | null; email: string | null };
  /** The next free times, so a helper can offer one. */
  free: Slot[];
}>;

export type ReplyData = {
  conversationId: string;
  messageId: string;
  text: string;
  by: string;
  memory: Memory;
  answerId?: string;
  learned?: { name?: string; phone?: string; email?: string; want?: string; facts?: Fact[] };
  /** The person said yes to this time. */
  book?: { start: string; title: string };
  /** A person has to take over. */
  handover?: { step: string; ask: string[] };
  /** A question without an approved answer, and what the helper would like to say. */
  question?: { text: string; quote: string; suggestion: string; source: string };
  leaveAlone?: boolean;
  end?: boolean;
};
export type Reply = Envelope<'reply', ReplyData>;

/** Facts for the results. `day` and `hour` are on the clock of the shop. */
export type When = { day: string; hour: number };
export type VisitEvent = 'visit.booked' | 'visit.moved' | 'visit.cancelled' | 'visit.confirmed';
export type VisitTold = When & { visitId: string; personId: string; name: string; phone: string | null; email: string | null; title: string; start: string; label: string; place: string; link: string; by: 'HELPER' | 'OWNER' };
export type DeskEvent =
  | Envelope<'talk.started', When & { conversationId: string; personId: string | null; channel: Channel; closed: boolean }>
  | Envelope<'person.new', When & { personId: string; channel: Channel }>
  | Envelope<'talk.ended', When & { conversationId: string; personId: string | null; channel: Channel; seconds: number; outcome: 'BOOKED' | 'HANDED' | 'ANSWERED' }>
  | Envelope<'question.asked', When & { answerId: string; question: string }>
  | { [T in VisitEvent]: Envelope<T, VisitTold> }[VisitEvent]
  | Envelope<'person.called', When & { personId: string; waitedMinutes: number }>
  | Envelope<'emails.sent', When & { n: number }>;

export type Hours = ({ from: number; to: number } | null)[];
export type ShopKnowledge = { name: string; owner: string; phone: string; about: string; timezone: string; hours: Hours; info: { topic: string; text: string; source: string }[]; paused: boolean };
export type HelperKnowledge = { id: HelperId; on: boolean; greeting: string; signature: string; book: boolean; askContact: boolean; hoursBefore: number };
export type AnswerKnowledge = { id: string; question: string; text: string; quotes: string[] };
export type RulesKnowledge = { from: number; to: number; maxTries: number; alone: string[] };
/** Keys: "shop", "rules", "helper:phone", "answer:<id>". A message without a value removes its key. */
export type Known = Envelope<'shop', ShopKnowledge> | Envelope<'helper', HelperKnowledge> | Envelope<'answer', AnswerKnowledge> | Envelope<'rules', RulesKnowledge>;

export type OrderKind = 'REPLY' | 'REMINDER' | 'OUTREACH' | 'NEWS' | 'ALERT';
export type Order = Envelope<'send', { ref: string; kind: OrderKind; personId: string | null; name: string; via: 'TEXT' | 'EMAIL'; to: string; subject?: string; text: string }>;
export type Report = Envelope<'sent' | 'held' | 'stopped', { ref: string; kind: OrderKind; personId: string | null; name: string; via: 'TEXT' | 'EMAIL'; to: string; subject?: string; text: string; why?: string; until?: string }>;

export type Dead = Envelope<'dead', { topic: string; partition: number; offset: string; group: string; error: string; message: Envelope | null }>;

/** Asked over Kafka and answered over Kafka: the api asks, the results service answers. */
export const ASK_RESULTS = `${PREFIX}results.ask`;
export type AskResults = { from: string; to: string };
