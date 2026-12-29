CREATE TABLE payer (code text PRIMARY KEY, name text NOT NULL, kind text NOT NULL, place int NOT NULL);
INSERT INTO payer (code, name, kind, place) VALUES
  ('CRESTLINE', 'Crestline Health', 'Commercial', 1), ('MEDICARE', 'Medicare', 'Public', 2), ('ADVANTAGE', 'Crestline Advantage', 'Medicare Advantage', 3),
  ('MEDICAID', 'Medicaid', 'Public', 4), ('SELF', 'Self-pay', 'Patient', 5);
CREATE TABLE batch (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'WAITING',
  leaves_at timestamptz NOT NULL,
  approved_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  claims int NOT NULL,
  cents bigint NOT NULL
);
CREATE TABLE deposit (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  payer text NOT NULL REFERENCES payer,
  day date NOT NULL,
  cents bigint NOT NULL,
  -- What the claims in it add up to.
  expected bigint NOT NULL,
  status text NOT NULL DEFAULT 'MATCHED',
  note text NOT NULL DEFAULT ''
);
CREATE INDEX ON deposit (day);
CREATE TABLE claim (
  id uuid PRIMARY KEY,
  claim_no text NOT NULL UNIQUE,
  -- One visit is billed once, also when the news about it arrives twice.
  appointment_id uuid NOT NULL UNIQUE,
  patient_id uuid NOT NULL,
  patient_name text NOT NULL,
  clinic_id uuid NOT NULL,
  staff_name text NOT NULL,
  payer text NOT NULL REFERENCES payer,
  member_no text NOT NULL DEFAULT '',
  service_code text NOT NULL,
  service text NOT NULL,
  kind text NOT NULL,
  service_day date NOT NULL,
  cents bigint NOT NULL CHECK (cents > 0),
  paid_cents bigint NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= cents),
  status text NOT NULL DEFAULT 'DRAFT',
  denial text NOT NULL DEFAULT '',
  auth_no text NOT NULL DEFAULT '',
  has_note boolean NOT NULL,
  sent_on date,
  answered_on date,
  appeal_by date,
  reworked_on date,
  recovered_on date,
  paid_on date,
  batch_id uuid REFERENCES batch,
  deposit_id uuid REFERENCES deposit,
  version int NOT NULL DEFAULT 0
);
CREATE SEQUENCE claim_no START 900000;
CREATE INDEX ON claim (service_day, clinic_id);
CREATE INDEX ON claim (patient_id);
CREATE INDEX ON claim (deposit_id);
CREATE INDEX claim_open ON claim (status, service_day) WHERE status <> 'PAID';
CREATE INDEX claim_denied ON claim (answered_on) WHERE denial <> '';
CREATE TABLE claim_event (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, claim_id uuid NOT NULL REFERENCES claim, at timestamptz NOT NULL DEFAULT now(), text text NOT NULL, actor text NOT NULL, tone text NOT NULL DEFAULT 'plain');
CREATE INDEX ON claim_event (claim_id, id);
CREATE TABLE invoice (
  id uuid PRIMARY KEY,
  invoice_no text NOT NULL UNIQUE,
  claim_id uuid REFERENCES claim,
  patient_id uuid NOT NULL,
  patient_name text NOT NULL,
  clinic_id uuid NOT NULL,
  about text NOT NULL,
  cents bigint NOT NULL CHECK (cents > 0),
  paid_cents bigint NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= cents),
  issued_on date NOT NULL,
  due_on date NOT NULL
);
CREATE SEQUENCE invoice_no START 700000;
CREATE INDEX ON invoice (patient_id);
CREATE INDEX invoice_open ON invoice (due_on) WHERE paid_cents < cents;
CREATE TABLE payment (id uuid PRIMARY KEY, invoice_id uuid NOT NULL REFERENCES invoice, cents bigint NOT NULL, method text NOT NULL, note text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now(), actor text NOT NULL);
