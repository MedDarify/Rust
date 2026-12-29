import { Bot, Globe, PackageOpen, ScanSearch, ShieldAlert, ShoppingBag, Sparkles, Tag, Undo2, Video, Warehouse, type LucideIcon } from "lucide-react";
import type { AgentKind, ChannelKind, OrderStatus, Role } from "./types";

export const AGENTS: Record<AgentKind, { name: string; icon: LucideIcon; color: string; job: string; watches: string }> = {
  stock: { name: "Stock", icon: PackageOpen, color: "var(--stock)", job: "Orders more before you run out", watches: "Sales pace, units left and how long each supplier takes" },
  pricing: { name: "Pricing", icon: Tag, color: "var(--pricing)", job: "Keeps prices right against other shops", watches: "Other shops' prices, slow stock and your margin after fees" },
  care: { name: "Care", icon: Undo2, color: "var(--care)", job: "Handles refund requests", watches: "Refund requests, the order behind them and the customer's history" },
  risk: { name: "Risk", icon: ShieldAlert, color: "var(--risk)", job: "Stops odd orders before they ship", watches: "Order size, first-time buyers, rushed shipping and address changes" },
  catalog: { name: "Catalog", icon: ScanSearch, color: "var(--catalog)", job: "Fixes gaps on product pages", watches: "Missing size guides and descriptions that say too little" },
};
export const AGENT_KINDS = Object.keys(AGENTS) as AgentKind[];

export const CHANNELS: Record<ChannelKind, { icon: LucideIcon; about: string }> = {
  online: { icon: Globe, about: "Your own website" },
  amazon: { icon: ShoppingBag, about: "Marketplace listings" },
  tiktok: { icon: Video, about: "Live and video sales" },
  assistants: { icon: Bot, about: "People who buy through an AI assistant" },
  wholesale: { icon: Warehouse, about: "Shops that buy in bulk" },
};
export const AskIcon = Sparkles;

export const STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  paid: { label: "To ship", tone: "warn" },
  held: { label: "On hold", tone: "bad" },
  shipped: { label: "Shipped", tone: "good" },
  cancelled: { label: "Cancelled", tone: "plain" },
  refunded: { label: "Refunded", tone: "plain" },
};
export type Tone = "warn" | "bad" | "good" | "plain";

export const ROLES: Record<Role, { name: string; about: string }> = {
  viewer: { name: "Viewer", about: "Sees everything, changes nothing" },
  approver: { name: "Approver", about: "Signs slips and works with orders and products" },
  admin: { name: "Admin", about: "Also changes guardrails, channels and the team" },
  owner: { name: "Owner", about: "Also changes the plan and other owners" },
};
const RANK: Role[] = ["viewer", "approver", "admin", "owner"];
export const can = (role: Role | undefined, need: Role) => !!role && RANK.indexOf(role) >= RANK.indexOf(need);
