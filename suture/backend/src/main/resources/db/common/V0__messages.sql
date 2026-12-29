-- The same two tables in every service: messages that go out, and those that came in.
CREATE TABLE outbox (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id uuid NOT NULL UNIQUE,
  target text NOT NULL,
  topic text NOT NULL,
  body text NOT NULL,
  actor text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  next_at timestamptz NOT NULL DEFAULT now(),
  tries int NOT NULL DEFAULT 0,
  sent_at timestamptz
);
CREATE INDEX outbox_open ON outbox (target, seq) WHERE sent_at IS NULL;
CREATE TABLE taken (
  id uuid PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now()
);
-- One row once the sample practice is loaded.
CREATE TABLE seeded (at timestamptz NOT NULL DEFAULT now());
