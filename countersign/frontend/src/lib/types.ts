export type Role = "viewer" | "approver" | "admin" | "owner";
export type AgentKind = "stock" | "pricing" | "care" | "risk" | "catalog";
export type ChannelKind = "online" | "amazon" | "tiktok" | "assistants" | "wholesale";
export type OrderStatus = "paid" | "held" | "shipped" | "cancelled" | "refunded";

export type Store = { id: string; name: string; order_prefix: string; plan: "starter" | "growth" | "scale"; onboarded: boolean; goal_cents: number; created_at: string };
export type Me = {
  user: { id: string; name: string; email: string };
  role: Role;
  store: Store;
  stores: { id: string; name: string; role: Role }[];
  prefs: { slips: boolean; alerts: boolean };
  channels: number;
};

export type Check = { label: string; value: string; pass: boolean };
export type SlipKind = "reorder" | "price" | "refund" | "hold" | "size_guide" | "describe";
export type Slip = {
  id: string;
  agent: AgentKind;
  kind: SlipKind;
  title: string;
  summary: string;
  subject_id: string | null;
  urgent: boolean;
  amount_cents: number;
  impact_cents: number;
  confidence: number;
  payload: {
    quantity?: number;
    unit_cost_cents?: number;
    supplier?: string;
    lead_days?: number;
    from_cents?: number;
    to_cents?: number;
    amount_cents?: number;
    order_id?: string;
    order_number?: string;
    reason?: string;
    note?: string;
    score?: number;
    names?: string[];
    description?: string;
  };
  checks: Check[];
  reasoning: string[];
  status: "waiting" | "approved" | "auto_approved" | "rejected" | "undone";
  reject_reason: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
  fits: boolean;
  art: Art | null;
};
export type Art = { art: string; tint: string };

export type Product = Art & {
  id: string;
  sku: string;
  name: string;
  category: string;
  price_cents: number;
  cost_cents: number;
  on_hand: number;
  inbound: number;
  lead_days: number;
  supplier: string;
  rival_name: string | null;
  rival_price_cents: number | null;
  has_size_guide: boolean;
  description: string;
};
export type ProductRow = Product & { pace: number; cover_days: number | null; state: "low" | "over" | "out" | "still" | "fine"; sold_14: number; daily: number[] };
export type PurchaseOrder = { id: string; number: number; product_id: string; supplier: string; qty: number; unit_cost_cents: number; status: "sent" | "received" | "cancelled"; expected_at: string; created_at: string };

export type SlipDetail = {
  slip: Slip;
  more: { product?: Product; pace?: number; daily?: number[]; shelf?: { on_hand: number; pace: number; without: number[]; coming: [number, number][] } };
  undo_hours: number;
};

export type Home = {
  briefing: {
    headline: string;
    revenue_cents: number;
    revenue_change: number | null;
    today_cents: number;
    goal_cents: number;
    forecast: { cents: number; low_cents: number; high_cents: number };
    handled: number;
    minutes_saved: number;
    minutes_per_task: number;
    alone_percent: number | null;
  };
  slips: Slip[];
  waiting: number;
  urgent: number;
  orders: number;
  orders_change: number | null;
  average_cents: number;
  conversion: number | null;
  revenue_daily: number[];
  hours: { ago: number; cents: number; before_cents: number }[];
  work: { agent: AgentKind; ago: number; n: number; asked: number }[];
  reasons: { reason: string; n: number; cents: number }[];
  funnel: { sessions: number; views: number; carts: number; checkouts: number; orders: number };
};

export type OrderRow = Partial<Art> & {
  id: string;
  number: number;
  status: OrderStatus;
  total_cents: number;
  refunded_cents: number;
  risk: number;
  express: boolean;
  placed_at: string;
  customer_id: string;
  customer: string;
  city: string;
  channel: ChannelKind;
  channel_name: string;
  item: string | null;
  units: number;
};
export type OrderPage = { orders: OrderRow[]; total: number; page: number; pages: number; channels: { channel: ChannelKind; name: string; n: number }[] };
export type OrderStats = {
  orders: number;
  orders_change: number | null;
  revenue_cents: number;
  revenue_change: number | null;
  average_cents: number;
  attention: number;
  to_ship: number;
  on_time: number | null;
  orders_daily: number[];
  revenue_daily: number[];
};
export type LogLine = { id: string; actor_kind: "agent" | "person" | "system"; actor: string; action: string; detail: string; link: string | null; decision_id: string | null; created_at: string };
export type OrderDetail = {
  order: { id: string; number: number; status: OrderStatus; total_cents: number; refunded_cents: number; risk: number; risk_notes: string[]; express: boolean; ship_city: string; tracking: string | null; placed_at: string; shipped_at: string | null };
  customer: Customer;
  channel: Channel;
  lines: (Art & { product_id: string; name: string; sku: string; qty: number; unit_cents: number; cost_cents: number })[];
  log: LogLine[];
  history: { orders: number; spent_cents: number };
  slip: Slip | null;
  refund: { reason: string; note: string; amount_cents: number; status: "open" | "approved" | "declined"; created_at: string } | null;
};

export type Customer = { id: string; name: string; email: string; city: string; note: string; marketing_ok: boolean; created_at: string };
export type CustomerRow = { id: string; name: string; email: string; city: string; marketing_ok: boolean; orders: number; spent_cents: number; refunds: number; last_order_at: string | null };
export type Segment = { id: string; name: string; min_orders: number; min_spend_cents: number; quiet_days: number; people: number; can_mail: number };

export type Agent = { id: string; kind: AgentKind; paused: boolean; auto_approve: boolean; amount_limit_cents: number; percent_limit: number; min_confidence: number; last_run_at: string | null };
export type AgentStats = { tasks: number; waiting: number; signed: number; alone: number; rejected: number; impact_cents: number };

export type Channel = { id: string; kind: ChannelKind; name: string; status: "connected" | "error" | "disconnected"; fee_bps: number; sync_stock: boolean; buffer_units: number; error: string | null; last_sync_at: string | null };
export type ChannelStats = { orders: number; revenue_cents: number; change: number | null; fee_cents: number; refunds: number };

export type Alert = { id: string; severity: "critical" | "warning" | "info"; title: string; body: string; link: string | null; resolved_at: string | null; created_at: string };
export type Bell = { items: { id: string; kind: "slip" | "alert"; agent?: AgentKind; title: string; body: string; urgent: boolean; link: string | null; at: string; new: boolean }[]; new: number; waiting: number; alerts: number };

export type Report = {
  store: string;
  from: string;
  to: string;
  now_cents: number;
  before_cents: number;
  change: number | null;
  channels: { name: string; kind: ChannelKind; now_cents: number; before_cents: number; orders: number; fee_bps: number }[];
  daily: number[];
  forecast: { cents: number; low_cents: number; high_cents: number; goal_cents: number };
  findings: { agent: AgentKind; title: string; body: string }[];
  products: { id: string; name: string; category: string; margin: number; sell_through: number; revenue_cents: number }[];
  shared?: number;
};

export type Answer = {
  text: string;
  stats: [string, string][];
  parts: [string, number][];
  rows: { title: string; sub: string; value: string; link: string | null; art: [string, string] | null }[];
  sources: string[];
  action: [string, string] | null;
  next: string[];
};
