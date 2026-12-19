CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE companies (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO companies (id, name, description) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Atlas Tech', 'Enterprise software and cloud solutions'),
    ('22222222-2222-2222-2222-222222222222', 'Maghreb Logistics', 'Supply chain and fleet management');