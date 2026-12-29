-- +goose Up
CREATE TABLE customers (
  id text PRIMARY KEY, name text NOT NULL, industry text NOT NULL DEFAULT '', city text NOT NULL DEFAULT '', website text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT 'ACTIVE' CHECK (state IN ('ACTIVE','NEW','PAUSED')), owner text NOT NULL DEFAULT '', since timestamptz NOT NULL DEFAULT now(),
  terms int NOT NULL DEFAULT 30 CHECK (terms BETWEEN 0 AND 180), credit numeric(12,2) NOT NULL DEFAULT 0, rate_per_km numeric(8,2) NOT NULL DEFAULT 12, color text NOT NULL DEFAULT '#495057',
  note text NOT NULL DEFAULT '', batch text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX customers_name ON customers (lower(name));
CREATE TABLE contacts (
  id text PRIMARY KEY, customer_id text NOT NULL REFERENCES customers ON DELETE CASCADE, name text NOT NULL, job text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', main boolean NOT NULL DEFAULT false
);
CREATE INDEX contacts_customer ON contacts (customer_id);
CREATE TABLE sites (
  id text PRIMARY KEY, customer_id text NOT NULL REFERENCES customers ON DELETE CASCADE, name text NOT NULL, city text NOT NULL, address text NOT NULL DEFAULT '',
  lat double precision NOT NULL, lng double precision NOT NULL, opens text NOT NULL DEFAULT '08:00', closes text NOT NULL DEFAULT '18:00', note text NOT NULL DEFAULT ''
);
CREATE INDEX sites_customer ON sites (customer_id);

-- A copy of what freight needs to know about the drivers. The fleet service owns them and tells us when they change.
CREATE TABLE crew (
  id text PRIMARY KEY, name text NOT NULL, vehicle_id text NOT NULL DEFAULT '', trailer text NOT NULL DEFAULT '', home text NOT NULL DEFAULT 'casa',
  cold boolean NOT NULL DEFAULT false, shift int NOT NULL DEFAULT 1, working boolean NOT NULL DEFAULT true
);

CREATE SEQUENCE shipment_numbers START 41000;
CREATE TABLE shipments (
  num bigint PRIMARY KEY DEFAULT nextval('shipment_numbers'), customer_id text NOT NULL REFERENCES customers,
  state text NOT NULL CHECK (state IN ('OPEN','PLANNED','LOADING','MOVING','DELIVERED','CANCELLED')), risk text NOT NULL DEFAULT 'OK' CHECK (risk IN ('OK','RISK','LATE')),
  priority text NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL','HIGH')), po text NOT NULL DEFAULT '', goods text NOT NULL DEFAULT '',
  pallets int NOT NULL CHECK (pallets BETWEEN 1 AND 26), kg int NOT NULL CHECK (kg > 0), cold boolean NOT NULL DEFAULT false, temp_set double precision NOT NULL DEFAULT 0, temp_now double precision NOT NULL DEFAULT 0,
  from_site text NOT NULL REFERENCES sites, to_site text NOT NULL REFERENCES sites,
  pickup_from timestamptz NOT NULL, pickup_to timestamptz NOT NULL, drop_from timestamptz NOT NULL, drop_to timestamptz NOT NULL,
  driver_id text NOT NULL DEFAULT '', driver text NOT NULL DEFAULT '', vehicle_id text NOT NULL DEFAULT '', trailer text NOT NULL DEFAULT '',
  roads jsonb NOT NULL DEFAULT '[]', km double precision NOT NULL DEFAULT 0, empty_km double precision NOT NULL DEFAULT 0,
  km_done double precision NOT NULL DEFAULT 0, seen_at timestamptz NOT NULL DEFAULT now(), wheel double precision NOT NULL DEFAULT 0, rest_until timestamptz NOT NULL DEFAULT 'epoch',
  leaves_at timestamptz NOT NULL, left_at timestamptz, done_at timestamptz, ends_at timestamptz NOT NULL, eta timestamptz, late_minutes int NOT NULL DEFAULT 0,
  on_time boolean NOT NULL DEFAULT true, late_why text NOT NULL DEFAULT '', rerouted text NOT NULL DEFAULT '', warm_told boolean NOT NULL DEFAULT false,
  rate numeric(12,2) NOT NULL DEFAULT 0, cost numeric(12,2) NOT NULL DEFAULT 0, instructions text NOT NULL DEFAULT '', booked_at timestamptz NOT NULL DEFAULT now(),
  CHECK (pickup_from <= pickup_to AND drop_from <= drop_to)
);
CREATE INDEX shipments_live ON shipments (state, leaves_at) WHERE state <> 'DELIVERED';
CREATE INDEX shipments_done ON shipments (done_at DESC) WHERE state = 'DELIVERED';
CREATE INDEX shipments_customer ON shipments (customer_id, done_at DESC);
CREATE INDEX shipments_driver ON shipments (driver_id, leaves_at DESC);

CREATE TABLE happenings (
  id bigserial PRIMARY KEY, shipment bigint NOT NULL REFERENCES shipments ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL, title text NOT NULL, note text NOT NULL DEFAULT '', who text NOT NULL DEFAULT '', agent boolean NOT NULL DEFAULT false
);
CREATE INDEX happenings_shipment ON happenings (shipment, at);
CREATE TABLE jams (road text PRIMARY KEY, speed double precision NOT NULL, reason text NOT NULL DEFAULT '', since timestamptz NOT NULL DEFAULT now(), until timestamptz NOT NULL);
CREATE TABLE links (token text PRIMARY KEY, shipment bigint NOT NULL REFERENCES shipments ON DELETE CASCADE, driver boolean NOT NULL DEFAULT false, by_whom text NOT NULL DEFAULT '', expires_at timestamptz NOT NULL);
CREATE INDEX links_shipment ON links (shipment);

-- Papers that belong to a shipment. Orders and invoices are written fresh when somebody opens them, so only uploads keep their file.
CREATE TABLE papers (
  id text PRIMARY KEY, shipment bigint REFERENCES shipments ON DELETE CASCADE, kind text NOT NULL, state text NOT NULL, name text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
  note text NOT NULL DEFAULT '', bytes int NOT NULL DEFAULT 0, type text NOT NULL DEFAULT 'application/pdf', data bytea, told boolean NOT NULL DEFAULT false, due_at timestamptz
);
CREATE INDEX papers_shipment ON papers (shipment);
CREATE INDEX papers_open ON papers (state, at DESC) WHERE state <> 'READY';

CREATE TABLE loops (id text PRIMARY KEY, day date NOT NULL, name text NOT NULL, driver text NOT NULL, vehicle text NOT NULL, leaves timestamptz NOT NULL, depot_name text NOT NULL, lat double precision NOT NULL, lng double precision NOT NULL);
CREATE TABLE loop_stops (
  id text PRIMARY KEY, loop text NOT NULL REFERENCES loops ON DELETE CASCADE, seq int NOT NULL, customer text NOT NULL, address text NOT NULL, color text NOT NULL,
  lat double precision NOT NULL, lng double precision NOT NULL, opens text NOT NULL, closes text NOT NULL, pallets int NOT NULL, unload int NOT NULL
);
CREATE INDEX loop_stops_loop ON loop_stops (loop, seq);

CREATE TABLE outbox (seq bigserial PRIMARY KEY, id text NOT NULL, name text NOT NULL, at timestamptz NOT NULL, who text NOT NULL, body text NOT NULL, sent_at timestamptz);
CREATE INDEX outbox_waiting ON outbox (seq) WHERE sent_at IS NULL;
CREATE TABLE seen (id text PRIMARY KEY, at timestamptz NOT NULL);
CREATE TABLE notes (key text PRIMARY KEY, value text NOT NULL);
