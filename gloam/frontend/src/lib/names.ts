import { Activity, AudioLines, BookOpen, Code2, File, FileText, Image as ImageIcon, Inbox, type LucideIcon, MessageSquare, Newspaper, ScanEye, Sparkles, Table2, WandSparkles } from "lucide-react";
import type { AgentKind, FileKind, MailLabel, PlanId, Role, RunState, Schedule, UsageKind } from "@/gen/views";

export type Tone = "plain" | "warn" | "bad" | "good" | "brand" | "dark";

export const FILE_KINDS: Record<FileKind, { name: string; icon: LucideIcon; color: string }> = {
  SHEET: { name: "Tables", icon: Table2, color: "#0a9a86" },
  DOC: { name: "Texts", icon: FileText, color: "#4c5fd5" },
  IMAGE: { name: "Pictures", icon: ImageIcon, color: "#d9662b" },
  CODE: { name: "Code", icon: Code2, color: "#8a3f9e" },
  OTHER: { name: "Other", icon: File, color: "#7a7d8c" },
};
export const AGENTS: Record<AgentKind, { icon: LucideIcon; color: string }> = {
  INBOX: { icon: Inbox, color: "#4c5fd5" },
  REPORT: { icon: Newspaper, color: "#d9662b" },
  WATCH: { icon: ScanEye, color: "#0a9a86" },
  TIDY: { icon: WandSparkles, color: "#8a3f9e" },
  DIGEST: { icon: BookOpen, color: "#b98200" },
  ASK: { icon: Sparkles, color: "#5d6072" },
};
export const RUNS: Record<RunState, { name: string; tone: Tone }> = {
  RUNNING: { name: "Working", tone: "brand" },
  WAITING: { name: "Waits for you", tone: "warn" },
  DONE: { name: "Done", tone: "good" },
  FAILED: { name: "Failed", tone: "bad" },
  STOPPED: { name: "Stopped", tone: "plain" },
};
export const LABELS: Record<MailLabel, { name: string; tone: Tone }> = { REPLY: { name: "Needs an answer", tone: "warn" }, FYI: { name: "Good to know", tone: "plain" }, NEWS: { name: "Newsletter", tone: "plain" } };
export const ROLES: Record<Role, { name: string; about: string }> = { ADMIN: { name: "Admin", about: "Can invite people, change the plan and see the log" }, MEMBER: { name: "Member", about: "Can use everything except the workspace settings" } };
export const PLANS: Record<PlanId, string> = { FREE: "Small", PLUS: "Studio", TEAM: "Company" };
/** The colour belongs to the kind, so it stays the same in every chart. */
export const USAGE: Record<UsageKind, { name: string; color: string; icon: LucideIcon; of: string }> = {
  CHAT: { name: "Chats", color: "var(--c1)", icon: MessageSquare, of: "answer" },
  AGENT: { name: "Agents", color: "var(--c2)", icon: Activity, of: "run" },
  DOC: { name: "Documents", color: "var(--c3)", icon: FileText, of: "suggestion" },
  IMAGE: { name: "Pictures", color: "var(--c4)", icon: ImageIcon, of: "picture" },
  VOICE: { name: "Voice", color: "var(--c5)", icon: AudioLines, of: "answer" },
};
export const USAGE_KINDS = Object.keys(USAGE) as UsageKind[];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const scheduleText = (s: Schedule) => (s.every === "MANUAL" ? "Only when you start it" : s.every === "HOUR" ? "Every hour" : s.every === "DAY" ? `Every day at ${s.at}` : `Every ${WEEKDAYS[s.weekday]} at ${s.at}`);

/* Soft tints for people, picked from the name, so the same person always looks the same. */
const TINTS = ["#d8d3ff", "#ffd5bf", "#c9e6ff", "#ffcfe0", "#cdeedd", "#fbe3a6"];
export const tintOf = (name: string) => TINTS[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
/** The colour of a project from its hue, readable on light and dark. */
export const hueOf = (hue: number) => `oklch(0.66 0.14 ${hue})`;
