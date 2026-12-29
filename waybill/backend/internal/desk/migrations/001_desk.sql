-- +goose Up
CREATE SEQUENCE exception_numbers START 1001;
CREATE TABLE exceptions (
  id text PRIMARY KEY DEFAULT 'EX-' || nextval('exception_numbers'), kind text NOT NULL, title text NOT NULL, summary text NOT NULL DEFAULT '',
  severity text NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')), state text NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN','WORKING','WAITING','RESOLVED')),
  shipment text NOT NULL DEFAULT '', customer_id text NOT NULL DEFAULT '', customer text NOT NULL DEFAULT '', driver_id text NOT NULL DEFAULT '', driver text NOT NULL DEFAULT '', vehicle text NOT NULL DEFAULT '', owner text NOT NULL DEFAULT '',
  impact numeric(12,2) NOT NULL DEFAULT 0, facts jsonb NOT NULL DEFAULT '[]', opened_at timestamptz NOT NULL DEFAULT now(), opened_by text NOT NULL DEFAULT '', agent boolean NOT NULL DEFAULT false,
  due_at timestamptz NOT NULL, resolved_at timestamptz, resolved_by_agent boolean NOT NULL DEFAULT false, outcome text NOT NULL DEFAULT '', cause text NOT NULL DEFAULT ''
);
CREATE INDEX exceptions_open ON exceptions (state, opened_at) WHERE state <> 'RESOLVED';
CREATE INDEX exceptions_time ON exceptions (opened_at DESC);
-- One open case for each problem of a shipment, however often we hear about it.
CREATE UNIQUE INDEX exceptions_once ON exceptions (shipment, kind) WHERE state <> 'RESOLVED' AND shipment <> '' AND kind <> 'OTHER';
CREATE TABLE steps (id bigserial PRIMARY KEY, exception text NOT NULL REFERENCES exceptions ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL, title text NOT NULL, note text NOT NULL DEFAULT '', who text NOT NULL DEFAULT '', agent boolean NOT NULL DEFAULT false);
CREATE INDEX steps_exception ON steps (exception, at);
CREATE TABLE rules (id text PRIMARY KEY, name text NOT NULL, condition text NOT NULL, over int NOT NULL DEFAULT 0, unit text NOT NULL DEFAULT '', actions jsonb NOT NULL DEFAULT '[]', level text NOT NULL CHECK (level IN ('ASK','DRAFT','AUTO')), active boolean NOT NULL DEFAULT true, runs int NOT NULL DEFAULT 0, last_at timestamptz, seq serial);

CREATE TABLE threads (
  id text PRIMARY KEY, subject text NOT NULL, kind text NOT NULL CHECK (kind IN ('CUSTOMER','DRIVER')), name text NOT NULL, company text NOT NULL DEFAULT '', customer_id text NOT NULL DEFAULT '', driver_id text NOT NULL DEFAULT '',
  shipment text NOT NULL DEFAULT '', color text NOT NULL DEFAULT '#495057', unread boolean NOT NULL DEFAULT false, waiting boolean NOT NULL DEFAULT false, state text NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN','DONE')), topic text NOT NULL DEFAULT 'OTHER',
  last text NOT NULL DEFAULT '', last_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX threads_time ON threads (last_at DESC);
CREATE TABLE messages (id text PRIMARY KEY, thread text NOT NULL REFERENCES threads ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(), out boolean NOT NULL, who text NOT NULL, text text NOT NULL, agent boolean NOT NULL DEFAULT false);
CREATE INDEX messages_thread ON messages (thread, at);
CREATE TABLE templates (id text PRIMARY KEY, name text NOT NULL, topic text NOT NULL, text text NOT NULL, auto boolean NOT NULL DEFAULT false, uses int NOT NULL DEFAULT 0, seq serial);
-- What the people of the sample company will write soon.
CREATE TABLE soon (id text PRIMARY KEY, thread text NOT NULL REFERENCES threads ON DELETE CASCADE, text text NOT NULL, due_at timestamptz NOT NULL);

CREATE TABLE outbox (seq bigserial PRIMARY KEY, id text NOT NULL, name text NOT NULL, at timestamptz NOT NULL, who text NOT NULL, body text NOT NULL, sent_at timestamptz);
CREATE INDEX outbox_waiting ON outbox (seq) WHERE sent_at IS NULL;
CREATE TABLE seen (id text PRIMARY KEY, at timestamptz NOT NULL);
