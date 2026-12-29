CREATE TABLE rule (kind text PRIMARY KEY, active boolean NOT NULL DEFAULT true, limit_value float8 NOT NULL);
-- What was found, with all it is based on, as it was at that moment.
CREATE TABLE finding (
  id uuid PRIMARY KEY,
  kind text NOT NULL,
  key text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN',
  body text NOT NULL,
  found_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now(),
  decided_by text NOT NULL DEFAULT '',
  decided_at timestamptz,
  note text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX finding_once ON finding (key) WHERE status = 'OPEN';
CREATE INDEX ON finding (decided_at);
CREATE TABLE answer (id uuid PRIMARY KEY, person_id text NOT NULL, question text NOT NULL, body text NOT NULL, asked_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON answer (person_id, asked_at DESC);
CREATE TABLE report (
  id uuid PRIMARY KEY, kind text NOT NULL, title text NOT NULL, month text NOT NULL, clinic_id text NOT NULL DEFAULT '', body text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT', written_at timestamptz NOT NULL DEFAULT now(), written_by text NOT NULL, approved_by text NOT NULL DEFAULT '', approved_at timestamptz
);
CREATE TABLE look (id int PRIMARY KEY CHECK (id = 1), at timestamptz NOT NULL, claims int NOT NULL, bookings int NOT NULL);
