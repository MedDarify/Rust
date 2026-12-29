-- +goose Up
CREATE TABLE agents (key text PRIMARY KEY, active boolean NOT NULL DEFAULT true);
CREATE TABLE skills (key text PRIMARY KEY, level text NOT NULL CHECK (level IN ('OBSERVE','RECOMMEND','DRAFT','APPROVE','AUTO')), guard int NOT NULL DEFAULT 0);
CREATE TABLE rails (key text PRIMARY KEY, active boolean NOT NULL DEFAULT true, value int NOT NULL DEFAULT 0);
CREATE TABLE pause (one boolean PRIMARY KEY DEFAULT true CHECK (one), paused boolean NOT NULL DEFAULT false, by_whom text NOT NULL DEFAULT '');
INSERT INTO pause DEFAULT VALUES;
CREATE SEQUENCE proposal_numbers START 10001;
CREATE TABLE proposals (
  id text PRIMARY KEY DEFAULT 'P-' || nextval('proposal_numbers'), agent text NOT NULL, skill text NOT NULL, subject text NOT NULL,
  title text NOT NULL, why text NOT NULL DEFAULT '', effect text NOT NULL DEFAULT '', impact jsonb NOT NULL DEFAULT '[]', plan jsonb NOT NULL DEFAULT '{}',
  shipment text NOT NULL DEFAULT '', driver_id text NOT NULL DEFAULT '', exception text NOT NULL DEFAULT '', thread text NOT NULL DEFAULT '', vehicle text NOT NULL DEFAULT '', customer text NOT NULL DEFAULT '',
  text text NOT NULL DEFAULT '', held text NOT NULL DEFAULT '', state text NOT NULL CHECK (state IN ('WAITING','APPROVED','AUTO','DISMISSED','GONE','FAILED')), urgent boolean NOT NULL DEFAULT false,
  measure int NOT NULL DEFAULT 0, minutes int NOT NULL DEFAULT 0, money numeric(12,2) NOT NULL DEFAULT 0, cold boolean NOT NULL DEFAULT false, high boolean NOT NULL DEFAULT false, score int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz, decided_at timestamptz, decided_by text NOT NULL DEFAULT '', reason text NOT NULL DEFAULT ''
);
-- One open idea for each thing. The next one has to wait for an answer.
CREATE UNIQUE INDEX proposals_once ON proposals (skill, subject) WHERE state = 'WAITING';
CREATE INDEX proposals_time ON proposals (created_at DESC);
CREATE INDEX proposals_skill ON proposals (skill, subject, created_at DESC);
CREATE TABLE outbox (seq bigserial PRIMARY KEY, id text NOT NULL, name text NOT NULL, at timestamptz NOT NULL, who text NOT NULL, body text NOT NULL, sent_at timestamptz);
CREATE INDEX outbox_waiting ON outbox (seq) WHERE sent_at IS NULL;
CREATE TABLE seen (id text PRIMARY KEY, at timestamptz NOT NULL);
