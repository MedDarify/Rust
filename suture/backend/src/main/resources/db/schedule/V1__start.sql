CREATE TABLE clinic (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  opens int NOT NULL,
  closes int NOT NULL CHECK (closes > opens),
  place int NOT NULL DEFAULT 0
);
CREATE TABLE closed_day (
  id uuid PRIMARY KEY,
  clinic_id uuid NOT NULL REFERENCES clinic,
  day date NOT NULL,
  reason text NOT NULL,
  UNIQUE (clinic_id, day)
);
CREATE TABLE room (
  id uuid PRIMARY KEY,
  clinic_id uuid NOT NULL REFERENCES clinic,
  name text NOT NULL,
  kind text NOT NULL,
  place int NOT NULL
);
CREATE TABLE staff (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL,
  title text NOT NULL DEFAULT '',
  clinic_id uuid NOT NULL REFERENCES clinic,
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  licence_no text NOT NULL DEFAULT '',
  licence_until date,
  starts_on date NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE shift (
  id uuid PRIMARY KEY,
  -- Empty means: nobody has it yet.
  staff_id uuid REFERENCES staff,
  clinic_id uuid NOT NULL REFERENCES clinic,
  day date NOT NULL,
  from_min int NOT NULL,
  to_min int NOT NULL CHECK (to_min > from_min),
  role text NOT NULL,
  published boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX shift_once ON shift (staff_id, day) WHERE staff_id IS NOT NULL;
CREATE INDEX shift_day ON shift (day, clinic_id);
CREATE TABLE time_off (
  id uuid PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES staff,
  from_day date NOT NULL,
  to_day date NOT NULL CHECK (to_day >= from_day),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'ASKED',
  decided_by text NOT NULL DEFAULT ''
);
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE booking (
  id uuid PRIMARY KEY,
  patient_id uuid NOT NULL,
  patient_name text NOT NULL,
  patient_phone text NOT NULL DEFAULT '',
  staff_id uuid NOT NULL REFERENCES staff,
  clinic_id uuid NOT NULL REFERENCES clinic,
  day date NOT NULL,
  starts_at timestamptz NOT NULL,
  minutes int NOT NULL CHECK (minutes BETWEEN 5 AND 240),
  kind text NOT NULL,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'BOOKED',
  source text NOT NULL DEFAULT 'PHONE',
  booked_on date NOT NULL,
  arrived_at timestamptz,
  roomed_at timestamptz,
  finished_at timestamptz,
  room_id uuid REFERENCES room,
  note text NOT NULL DEFAULT '',
  again boolean NOT NULL DEFAULT false,
  version int NOT NULL DEFAULT 0,
  -- Two people can't get the same time with the same provider, also when they book in the same second.
  CONSTRAINT one_at_a_time EXCLUDE USING gist (
    staff_id WITH =, tsrange(starts_at AT TIME ZONE 'UTC', (starts_at AT TIME ZONE 'UTC') + minutes * interval '1 minute') WITH &&
  ) WHERE (status IN ('BOOKED', 'ARRIVED', 'IN_ROOM'))
);
CREATE INDEX booking_day ON booking (day, clinic_id);
CREATE INDEX booking_patient ON booking (patient_id, starts_at DESC);
CREATE INDEX booking_staff ON booking (staff_id, day);
CREATE UNIQUE INDEX one_per_room ON booking (room_id) WHERE status = 'IN_ROOM';
CREATE TABLE waiting (
  id uuid PRIMARY KEY,
  patient_id uuid NOT NULL,
  patient_name text NOT NULL,
  patient_phone text NOT NULL DEFAULT '',
  clinic_id uuid NOT NULL REFERENCES clinic,
  kind text NOT NULL,
  wants text NOT NULL DEFAULT '',
  minutes int NOT NULL,
  since date NOT NULL
);
