-- Money is stored in cents. Times are stored in UTC.

CREATE TABLE users (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE stores (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    order_prefix text NOT NULL,
    plan text NOT NULL,
    onboarded boolean NOT NULL,
    goal_cents bigint NOT NULL,
    next_order integer NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE members (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role text NOT NULL,
    prefs jsonb NOT NULL,
    seen_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE sessions (
    id uuid PRIMARY KEY,
    token_hash text NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE invites (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    email text NOT NULL,
    role text NOT NULL,
    token_hash text NOT NULL UNIQUE,
    invited_by text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE channels (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    kind text NOT NULL,
    name text NOT NULL,
    status text NOT NULL,
    fee_bps integer NOT NULL,
    sync_stock boolean NOT NULL,
    buffer_units integer NOT NULL,
    error text,
    last_sync_at timestamptz,
    created_at timestamptz NOT NULL
);

CREATE TABLE products (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    sku text NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    art text NOT NULL,
    tint text NOT NULL,
    price_cents bigint NOT NULL,
    cost_cents bigint NOT NULL,
    on_hand integer NOT NULL,
    inbound integer NOT NULL,
    lead_days integer NOT NULL,
    supplier text NOT NULL,
    rival_name text,
    rival_price_cents bigint,
    has_size_guide boolean NOT NULL,
    description text NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE customers (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    name text NOT NULL,
    email text NOT NULL,
    city text NOT NULL,
    note text NOT NULL,
    marketing_ok boolean NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE orders (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    number integer NOT NULL,
    customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    channel_id uuid NOT NULL REFERENCES channels (id) ON DELETE CASCADE,
    status text NOT NULL,
    total_cents bigint NOT NULL,
    refunded_cents bigint NOT NULL,
    risk integer NOT NULL,
    risk_notes jsonb NOT NULL,
    express boolean NOT NULL,
    ship_city text NOT NULL,
    tracking text,
    placed_at timestamptz NOT NULL,
    shipped_at timestamptz
);

CREATE TABLE order_items (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    qty integer NOT NULL,
    unit_cents bigint NOT NULL
);

CREATE TABLE refund_requests (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    amount_cents bigint NOT NULL,
    reason text NOT NULL,
    note text NOT NULL,
    status text NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE agents (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    kind text NOT NULL,
    paused boolean NOT NULL,
    auto_approve boolean NOT NULL,
    amount_limit_cents bigint NOT NULL,
    percent_limit integer NOT NULL,
    min_confidence integer NOT NULL,
    last_run_at timestamptz
);

CREATE TABLE decisions (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    agent text NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    summary text NOT NULL,
    subject_id uuid,
    urgent boolean NOT NULL,
    amount_cents bigint NOT NULL,
    impact_cents bigint NOT NULL,
    confidence integer NOT NULL,
    payload jsonb NOT NULL,
    checks jsonb NOT NULL,
    reasoning jsonb NOT NULL,
    status text NOT NULL,
    undo jsonb,
    reject_reason text,
    decided_by text,
    decided_at timestamptz,
    created_at timestamptz NOT NULL
);

CREATE TABLE purchase_orders (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    number integer NOT NULL,
    product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    supplier text NOT NULL,
    qty integer NOT NULL,
    unit_cost_cents bigint NOT NULL,
    status text NOT NULL,
    decision_id uuid,
    expected_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE activities (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    actor_kind text NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    detail text NOT NULL,
    link text,
    decision_id uuid,
    created_at timestamptz NOT NULL
);

CREATE TABLE alerts (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    key text NOT NULL,
    severity text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    link text,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL
);

CREATE TABLE segments (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    name text NOT NULL,
    min_orders integer NOT NULL,
    min_spend_cents bigint NOT NULL,
    quiet_days integer NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE messages (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    segment_id uuid,
    subject text NOT NULL,
    body text NOT NULL,
    sent_by text NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE traffic (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    day date NOT NULL,
    sessions integer NOT NULL,
    views integer NOT NULL,
    carts integer NOT NULL,
    checkouts integer NOT NULL
);

CREATE TABLE api_keys (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    name text NOT NULL,
    prefix text NOT NULL,
    key_hash text NOT NULL UNIQUE,
    last_used_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL
);

CREATE TABLE shares (
    id uuid PRIMARY KEY,
    store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    payload jsonb NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX members_once ON members (store_id, user_id);
CREATE UNIQUE INDEX agents_once ON agents (store_id, kind);
CREATE UNIQUE INDEX products_sku ON products (store_id, sku);
CREATE UNIQUE INDEX orders_number ON orders (store_id, number);
CREATE UNIQUE INDEX purchase_orders_number ON purchase_orders (store_id, number);
CREATE UNIQUE INDEX traffic_once ON traffic (store_id, day);
CREATE UNIQUE INDEX alerts_open_once ON alerts (store_id, key) WHERE resolved_at IS NULL;
-- An agent cannot put the same question on the pile twice.
CREATE UNIQUE INDEX decisions_waiting_once ON decisions (store_id, kind, subject_id) WHERE status = 'waiting';
CREATE INDEX orders_recent ON orders (store_id, placed_at DESC);
CREATE INDEX orders_customer ON orders (customer_id);
CREATE INDEX orders_channel ON orders (channel_id);
CREATE INDEX order_items_order ON order_items (order_id);
CREATE INDEX order_items_product ON order_items (store_id, product_id);
CREATE INDEX activities_recent ON activities (store_id, created_at DESC);
CREATE INDEX decisions_recent ON decisions (store_id, status, created_at DESC);
CREATE INDEX customers_store ON customers (store_id);

ALTER TABLE orders ADD CHECK (refunded_cents >= 0 AND refunded_cents <= total_cents);
ALTER TABLE products ADD CHECK (price_cents >= 0 AND cost_cents >= 0 AND on_hand >= 0 AND inbound >= 0);
ALTER TABLE order_items ADD CHECK (qty > 0);
