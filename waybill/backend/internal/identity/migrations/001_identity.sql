-- +goose Up
CREATE TABLE company (one boolean PRIMARY KEY DEFAULT true CHECK (one), name text NOT NULL, city text NOT NULL DEFAULT '', timezone text NOT NULL);
CREATE TABLE people (
  id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, password text NOT NULL,
  role text NOT NULL CHECK (role IN ('OWNER','DISPATCH','FLEET','CUSTOMERS','VIEWER')), active boolean NOT NULL DEFAULT true, seen_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX people_email ON people (lower(email));
-- Only a fingerprint of the token is stored, so nobody can sign in with a copy of this table.
CREATE TABLE sessions (token text PRIMARY KEY, person text NOT NULL REFERENCES people ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE INDEX sessions_person ON sessions (person);
CREATE TABLE invites (id text PRIMARY KEY, token text NOT NULL UNIQUE, email text NOT NULL, role text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE attempts (key text NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX attempts_key ON attempts (key, at);
CREATE TABLE log (id text PRIMARY KEY, at timestamptz NOT NULL, who text NOT NULL, agent boolean NOT NULL DEFAULT false, area text NOT NULL, text text NOT NULL, target text NOT NULL DEFAULT '');
CREATE INDEX log_at ON log (at DESC);
CREATE TABLE outbox (seq bigserial PRIMARY KEY, id text NOT NULL, name text NOT NULL, at timestamptz NOT NULL, who text NOT NULL, body text NOT NULL, sent_at timestamptz);
CREATE INDEX outbox_waiting ON outbox (seq) WHERE sent_at IS NULL;
CREATE TABLE seen (id text PRIMARY KEY, at timestamptz NOT NULL);
