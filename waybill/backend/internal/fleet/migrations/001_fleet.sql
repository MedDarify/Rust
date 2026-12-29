-- +goose Up
CREATE TABLE vehicles (
  id text PRIMARY KEY, make text NOT NULL, model text NOT NULL, year int NOT NULL, vin text NOT NULL, plate text NOT NULL, color text NOT NULL DEFAULT '#e8e2d4',
  state text NOT NULL DEFAULT 'READY' CHECK (state IN ('READY','SERVICE','STOPPED')), cold boolean NOT NULL DEFAULT false, trailer text NOT NULL DEFAULT '', home text NOT NULL,
  odometer double precision NOT NULL DEFAULT 0, engine_hours double precision NOT NULL DEFAULT 0, fuel double precision NOT NULL DEFAULT 80, brakes double precision NOT NULL DEFAULT 0, tyres double precision NOT NULL DEFAULT 0,
  battery double precision NOT NULL DEFAULT 27.4, next_service double precision NOT NULL DEFAULT 60000, km_month double precision NOT NULL DEFAULT 0, since timestamptz NOT NULL DEFAULT now(), told_at timestamptz
);
CREATE UNIQUE INDEX vehicles_vin ON vehicles (vin);
CREATE UNIQUE INDEX vehicles_plate ON vehicles (upper(plate));
CREATE TABLE drivers (
  id text PRIMARY KEY, name text NOT NULL, phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', home text NOT NULL, off boolean NOT NULL DEFAULT false,
  vehicle_id text UNIQUE REFERENCES vehicles, cold boolean NOT NULL DEFAULT false, hazard boolean NOT NULL DEFAULT false, since timestamptz NOT NULL DEFAULT now(),
  licence text NOT NULL DEFAULT '', licence_until date NOT NULL, medical_until date NOT NULL, rating double precision NOT NULL DEFAULT 5, note text NOT NULL DEFAULT ''
);
CREATE TABLE services (
  id text PRIMARY KEY, vehicle_id text NOT NULL REFERENCES vehicles ON DELETE CASCADE, kind text NOT NULL, workshop text NOT NULL, at timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('PLANNED','DONE','CANCELLED')), cost numeric(12,2) NOT NULL DEFAULT 0, odometer int NOT NULL DEFAULT 0, note text NOT NULL DEFAULT '', by_whom text NOT NULL DEFAULT ''
);
CREATE INDEX services_vehicle ON services (vehicle_id, at DESC);
CREATE TABLE outbox (seq bigserial PRIMARY KEY, id text NOT NULL, name text NOT NULL, at timestamptz NOT NULL, who text NOT NULL, body text NOT NULL, sent_at timestamptz);
CREATE INDEX outbox_waiting ON outbox (seq) WHERE sent_at IS NULL;
CREATE TABLE seen (id text PRIMARY KEY, at timestamptz NOT NULL);
