CREATE TABLE patient (
  id uuid PRIMARY KEY,
  record_no text NOT NULL UNIQUE,
  name text NOT NULL,
  born date NOT NULL,
  sex text NOT NULL,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  payer text NOT NULL,
  member_no text NOT NULL DEFAULT '',
  clinic_id uuid NOT NULL,
  since date NOT NULL,
  last_visit date,
  -- When this person should be seen again. Empty when no follow-up is needed.
  follow_up date
);
CREATE SEQUENCE record_no START 50000;
CREATE INDEX patient_name ON patient (lower(name));
CREATE INDEX patient_last ON patient (last_visit);
CREATE TABLE allergy (id uuid PRIMARY KEY, patient_id uuid NOT NULL REFERENCES patient, name text NOT NULL, reaction text NOT NULL DEFAULT '', year text NOT NULL DEFAULT '');
CREATE INDEX ON allergy (patient_id);
CREATE TABLE problem (id uuid PRIMARY KEY, patient_id uuid NOT NULL REFERENCES patient, name text NOT NULL, since text NOT NULL, state text NOT NULL DEFAULT 'ACTIVE');
CREATE INDEX ON problem (patient_id);
CREATE TABLE medicine (
  id uuid PRIMARY KEY, patient_id uuid NOT NULL REFERENCES patient, name text NOT NULL, dose text NOT NULL, how text NOT NULL,
  runs_out date NOT NULL, refills int NOT NULL DEFAULT 0, state text NOT NULL DEFAULT 'ACTIVE'
);
CREATE INDEX ON medicine (patient_id);
CREATE INDEX ON medicine (runs_out) WHERE state = 'ACTIVE';
CREATE TABLE test_result (
  id uuid PRIMARY KEY, patient_id uuid NOT NULL REFERENCES patient, name text NOT NULL, kind text NOT NULL, value float8, unit text NOT NULL DEFAULT '',
  low float8, high float8, taken_on date NOT NULL, reading text NOT NULL DEFAULT '', seen_by text NOT NULL DEFAULT ''
);
CREATE INDEX ON test_result (patient_id, taken_on);
CREATE INDEX ON test_result (taken_on) WHERE seen_by = '';
CREATE TABLE message (id uuid PRIMARY KEY, patient_id uuid NOT NULL REFERENCES patient, from_patient boolean NOT NULL, body text NOT NULL, at timestamptz NOT NULL, author text NOT NULL, seen boolean NOT NULL DEFAULT false);
CREATE INDEX ON message (patient_id, at);
CREATE INDEX ON message (at) WHERE from_patient AND NOT seen;
-- A visit has the id of its booking.
CREATE TABLE visit (
  id uuid PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES patient,
  staff_id uuid NOT NULL,
  staff_name text NOT NULL,
  clinic_id uuid NOT NULL,
  at timestamptz NOT NULL,
  kind text NOT NULL,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'DRAFT',
  story text NOT NULL DEFAULT '',
  findings text NOT NULL DEFAULT '',
  assessment text NOT NULL DEFAULT '',
  plan text NOT NULL DEFAULT '',
  service_code text NOT NULL,
  signed_by text NOT NULL DEFAULT '',
  signed_at timestamptz,
  version int NOT NULL DEFAULT 0
);
CREATE INDEX ON visit (patient_id, at DESC);
CREATE INDEX visit_open ON visit (at) WHERE status = 'DRAFT';
CREATE INDEX ON visit (signed_at);
