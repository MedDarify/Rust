import { AtSign, BellRing, Building2, Coffee, Compass, GraduationCap, Hotel, House, type LucideIcon, Mail, MessageCircle, MessageSquareText, MonitorSmartphone, Phone, Stethoscope, Store } from "lucide-react";
import type { AnswerState, Channel, HelperId, LeadState, Outcome, PlanId, Role, Trade, VisitState } from "@/gen/views";

export type Tone = "plain" | "warn" | "bad" | "good" | "phone" | "chat" | "email" | "finder" | "visitors" | "reminders";
export type Kind = { name: string; icon: LucideIcon; tone: Tone; color: string; soft: string };
const of = (tone: Tone) => ({ tone, color: `var(--${tone})`, soft: `var(--${tone}-soft)` });

/** A helper keeps its colour everywhere: on its card, in a list and in a chart. */
export const HELPERS: Record<HelperId, Kind & { does: string; unit: [one: string, many: string]; about: string }> = {
  phone: { name: "Phone", icon: Phone, ...of("phone"), does: "Answers every call, day and night.", unit: ["call", "calls"], about: "Picks up, asks what people need, books a visit or takes a message for you." },
  chat: { name: "Website chat", icon: MessageCircle, ...of("chat"), does: "Talks to visitors on your website.", unit: ["chat", "chats"], about: "Answers in the little window on your website, with the answers you approved." },
  email: { name: "Email", icon: Mail, ...of("email"), does: "Replies to new emails for you.", unit: ["reply", "replies"], about: "Writes back within a minute, and offers times for a visit." },
  finder: { name: "Finding customers", icon: Compass, ...of("finder"), does: "Writes to businesses near you.", unit: ["letter", "letters"], about: "Looks for businesses that could need you, and writes a first letter." },
  visitors: { name: "Website visitors", icon: MonitorSmartphone, ...of("visitors"), does: "Shows which businesses looked at your website.", unit: ["business found", "businesses found"], about: "Tells you which businesses looked at your website, and what they read." },
  reminders: { name: "Visit reminders", icon: BellRing, ...of("reminders"), does: "Texts people before a visit.", unit: ["text", "texts"], about: "Sends a text before each visit, with a link to say yes or no." },
};
export const HELPER_IDS = Object.keys(HELPERS) as HelperId[];

export const CHANNELS: Record<Channel, Kind & { talk: string }> = {
  PHONE: { name: "Phone", talk: "Phone call", icon: Phone, ...of("phone") },
  CHAT: { name: "Website chat", talk: "Website chat", icon: MessageCircle, ...of("chat") },
  EMAIL: { name: "Email", talk: "Email", icon: Mail, ...of("email") },
  TEXT: { name: "Text", talk: "Text message", icon: MessageSquareText, ...of("reminders") },
};
export const HELPER_OF: Partial<Record<Channel, HelperId>> = { PHONE: "phone", CHAT: "chat", EMAIL: "email", TEXT: "reminders" };
export const OUTCOMES: Record<Outcome, { name: string; tone: Tone }> = { BOOKED: { name: "Visit booked", tone: "email" }, HANDED: { name: "Handed to you", tone: "warn" }, ANSWERED: { name: "Answered", tone: "good" } };
export const VISITS: Record<VisitState, { name: string; tone: Tone }> = { BOOKED: { name: "Booked", tone: "plain" }, CONFIRMED: { name: "Confirmed", tone: "good" }, DONE: { name: "Done", tone: "plain" }, CANCELLED: { name: "Cancelled", tone: "bad" } };
export const LEADS: Record<LeadState, { name: string; tone: Tone }> = { WAITING: { name: "Waits for your yes", tone: "warn" }, SENT: { name: "Sent", tone: "plain" }, OPENED: { name: "Opened", tone: "phone" }, REPLIED: { name: "Wrote back", tone: "good" }, SKIPPED: { name: "Not sent", tone: "plain" } };
export const ANSWERS: Record<AnswerState, string> = { WAITING: "Waits for you", APPROVED: "In use", REFUSED: "Not used" };
export const TRADES: Record<Trade, { name: string; icon: LucideIcon }> = {
  CAFE: { name: "Café", icon: Coffee },
  SCHOOL: { name: "School", icon: GraduationCap },
  HOTEL: { name: "Hotel", icon: Hotel },
  CLINIC: { name: "Clinic", icon: Stethoscope },
  SHOP: { name: "Shop", icon: Store },
  OFFICE: { name: "Office", icon: Building2 },
  HOME: { name: "Homes", icon: House },
};
export const ROLES: Record<Role, { name: string; about: string }> = { OWNER: { name: "Owner", about: "Can change everything" }, STAFF: { name: "Staff", about: "Can work with people, visits and answers, but not change the team or the settings" } };
export const PLANS: Record<PlanId, { name: string; price: number; members: number; talks: number; about: string }> = {
  SOLO: { name: "Solo", price: 49, members: 1, talks: 200, about: "For one person with a phone" },
  SHOP: { name: "Shop", price: 149, members: 5, talks: 1000, about: "For a shop with a small team" },
  BUSY: { name: "Busy shop", price: 349, members: 25, talks: 5000, about: "For several crews on the road" },
};
export const WAYS = [["SCREEN", "Here"], ["TEXT", "Text"], ["EMAIL", "Email"]] as const;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Monday first. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const EMAIL_ICON = AtSign;
