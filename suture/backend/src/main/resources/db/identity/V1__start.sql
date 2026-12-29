CREATE TABLE organization (
  id int PRIMARY KEY CHECK (id = 1),
  name text NOT NULL,
  timezone text NOT NULL,
  phone text NOT NULL DEFAULT ''
);
CREATE TABLE person (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  last_seen timestamptz
);
CREATE TABLE session (
  token_hash text PRIMARY KEY,
  person_id uuid NOT NULL REFERENCES person ON DELETE CASCADE,
  device text NOT NULL,
  used_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX session_person ON session (person_id);
CREATE TABLE invite (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  role text NOT NULL,
  invited_by text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE activity (
  id uuid PRIMARY KEY,
  at timestamptz NOT NULL,
  actor text NOT NULL,
  service text NOT NULL,
  text text NOT NULL,
  target text NOT NULL DEFAULT ''
);
CREATE INDEX activity_at ON activity (at DESC);
